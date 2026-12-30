import type {
  Database,
  DatabaseClient as PrismaDatabaseClient,
  ResultType,
  Collection,
  CollectionRowOf,
  DefaultCollectionTypeState,
  HasRow,
  HasTypeState,
  PostgresClient,
} from "@catalyst-v2/db";
import { or } from "@catalyst-v2/db";
import type { OjtRecordsRepository } from "@core/modules/ojt-records/application/ports/ojt-records-repository";
import type {
  OjtLinkedPlacementFacts,
  OjtPlacementChangeFacts,
  OjtPlacementOverviewFacts,
  OjtRecordsDetailFacts,
  OjtRecordsOverviewFacts,
  OjtTimeRecordFacts,
  OjtWeeklyReportFacts,
} from "@core/modules/ojt-records/domain/ojt-records-view";
import { toBigIntId } from "@core/shared/keys";
import { decodeRowResult, liftRowResult } from "@core/shared/persistence-row";
import type { RowDecodeError } from "@core/shared/persistence-row";
import { repositoryOnActiveDatabase } from "@core/shared/transaction";
import type { Schema } from "effect";
import { Effect, Result } from "effect";

import type {
  detailSubmissionSchema,
  detailTimeRecordSchema,
  detailWeeklyReportSchema,
} from "./ojt-records-row-schemas";
import {
  changeRequestRecordSchema,
  detailPlacementRecordSchema,
  groupedMinutesRowSchema,
  hoursRowSchema,
  linkedPlacementRecordSchema,
  nameRowSchema,
  overviewPlacementRecordSchema,
} from "./ojt-records-row-schemas";
import { asOjtRecordsError } from "./persistence-errors";

type DbContract<T> = T extends PostgresClient<infer C, infer _> ? C : never;

type Contract = DbContract<Database>;

type IncludeRefinement<Model extends string> = Pick<
  Collection<Contract, Model>,
  "select" | "include" | "orderBy" | "limit" | "where"
> &
  HasRow<CollectionRowOf<Collection<Contract, Model>>> &
  HasTypeState<DefaultCollectionTypeState> & { readonly modelName: Model };

const dateOf = (value: Date | string) =>
  typeof value === "string" ? new Date(value) : value;

const nullableDateOf = (value: Date | string | null) =>
  value === null ? null : dateOf(value);

const isoOf = (value: Date | null | undefined) =>
  value === null || value === undefined ? null : value.toISOString();

const dateKeyOf = (value: Date | string | null | undefined) =>
  value === null || value === undefined
    ? null
    : dateOf(value).toISOString().slice(0, 10);

const requiredDateKeyOf = (value: Date | string) =>
  dateOf(value).toISOString().slice(0, 10);

type OjtRecordsDatabaseReason = Parameters<typeof asOjtRecordsError>[1];

const decode = <A>(
  reason: OjtRecordsDatabaseReason,
  result: Result.Result<A, RowDecodeError>
) => liftRowResult(result, (cause) => asOjtRecordsError(cause, reason));

const dbResultCall = <A>(
  reason: OjtRecordsDatabaseReason,
  run: () => Promise<Result.Result<A, RowDecodeError>>
) =>
  Effect.gen(function* dbResultCallEffect() {
    const result = yield* Effect.tryPromise({
      catch: (cause) => asOjtRecordsError(cause, reason),
      try: run,
    });

    return yield* decode(reason, result);
  });

const overviewPlacementQuery = (client: PrismaDatabaseClient) =>
  client.orm.public.Placement.select(
    "carryOverMinutes",
    "completedAt",
    "confirmedAt",
    "deployedAt",
    "endReason",
    "endedAt",
    "id",
    "officialCompletionDate",
    "officialStartDate",
    "positionTitle",
    "requiredHoursSnapshot",
    "slug",
    "source",
    "status"
  )
    .include("adviser")
    .include("company")
    .include("program")
    .include("section");

type OverviewPlacementRecord = ResultType<
  ReturnType<typeof overviewPlacementQuery>
>;

const overviewRecordOf = (row: OverviewPlacementRecord) => ({
  ...row,
  officialCompletionDate: nullableDateOf(row.officialCompletionDate),
  officialStartDate: nullableDateOf(row.officialStartDate),
});

interface HoursTotals {
  approvedMinutes: number;
  pendingMinutes: number;
}

const overviewFactOf = (
  recordInput: OverviewPlacementRecord,
  hours: HoursTotals
) =>
  Result.map(
    decodeRowResult(
      overviewPlacementRecordSchema,
      overviewRecordOf(recordInput)
    ),
    (record) =>
      ({
        adviserName: record.adviser?.name ?? "",
        approvedMinutes: hours.approvedMinutes,
        carryOverMinutes: record.carryOverMinutes,
        companyName: record.company.registeredName,
        completedAt: isoOf(record.completedAt),
        confirmedAt: record.confirmedAt.toISOString(),
        deployedAt: isoOf(record.deployedAt),
        endReason: record.endReason,
        endedAt: isoOf(record.endedAt),
        id: record.id.toString(),
        officialCompletionDate: dateKeyOf(record.officialCompletionDate),
        officialStartDate: dateKeyOf(record.officialStartDate),
        pendingMinutes: hours.pendingMinutes,
        positionTitle: record.positionTitle,
        programCode: record.program.abbreviation,
        programName: record.program.name,
        requiredHoursSnapshot: record.requiredHoursSnapshot,
        sectionName: record.section?.generatedName ?? null,
        slug: record.slug,
        source: record.source === "external" ? "external" : "portal",
        status: record.status,
      }) satisfies OjtPlacementOverviewFacts
  );

const hoursFromRows = (
  rowsInput: readonly { renderedMinutes: number | null; status: string }[]
) =>
  Result.map(
    Result.all(rowsInput.map((row) => decodeRowResult(hoursRowSchema, row))),
    (rows) => {
      let approvedMinutes = 0;
      let pendingMinutes = 0;

      for (const row of rows) {
        const minutes = row.renderedMinutes ?? 0;

        if (row.status === "approved") {
          approvedMinutes += minutes;
        } else if (row.status === "submitted") {
          pendingMinutes += minutes;
        }
      }

      return { approvedMinutes, pendingMinutes } satisfies HoursTotals;
    }
  );

const hoursFromGrouped = (
  rowsInput: readonly {
    _sum: { renderedMinutes: number | null };
    placementId: bigint;
    status: string;
  }[]
) =>
  Result.map(
    Result.all(
      rowsInput.map((row) => decodeRowResult(groupedMinutesRowSchema, row))
    ),
    (rows) => {
      const totals = new Map<bigint, HoursTotals>();

      for (const row of rows) {
        const current = totals.get(row.placementId) ?? {
          approvedMinutes: 0,
          pendingMinutes: 0,
        };

        const minutes = row._sum.renderedMinutes ?? 0;

        if (row.status === "approved") {
          current.approvedMinutes += minutes;
        } else if (row.status === "submitted") {
          current.pendingMinutes += minutes;
        }

        totals.set(row.placementId, current);
      }

      return totals;
    }
  );

const linkedPlacementQuery = (client: PrismaDatabaseClient) =>
  client.orm.public.Placement.select(
    "officialCompletionDate",
    "officialStartDate",
    "positionTitle",
    "slug",
    "status"
  ).include("company");

type LinkedPlacementRecord = ResultType<
  ReturnType<typeof linkedPlacementQuery>
>;

const linkedPlacementRecordOf = (row: LinkedPlacementRecord) => ({
  ...row,
  officialCompletionDate: nullableDateOf(row.officialCompletionDate),
  officialStartDate: nullableDateOf(row.officialStartDate),
});

const linkedPlacementFactOf = (recordInput: LinkedPlacementRecord) =>
  Result.map(
    decodeRowResult(
      linkedPlacementRecordSchema,
      linkedPlacementRecordOf(recordInput)
    ),
    (record) =>
      ({
        companyName: record.company.registeredName,
        officialCompletionDate: dateKeyOf(record.officialCompletionDate),
        officialStartDate: dateKeyOf(record.officialStartDate),
        positionTitle: record.positionTitle,
        slug: record.slug,
        status: record.status,
      }) satisfies OjtLinkedPlacementFacts
  );

const changeRequestQuery = (client: PrismaDatabaseClient) =>
  client.orm.public.PlacementChangeRequest.select(
    "carryOverMinutesApproved",
    "createdAt",
    "decidedAt",
    "id",
    "reason",
    "requestType",
    "slug",
    "status"
  )
    .include("placement", (placement: IncludeRefinement<"Placement">) =>
      placement.include("company")
    )
    .include("requestedBy")
    .include(
      "resultingPlacement",
      (placement: IncludeRefinement<"Placement">) =>
        placement.include("company")
    )
    .include("reviewer");

type ChangeRequestRecord = ResultType<ReturnType<typeof changeRequestQuery>>;

const changeRequestFactOf = (recordInput: ChangeRequestRecord) => {
  const { placement } = recordInput;

  if (placement === null) {
    return Result.succeed(null);
  }

  const record = {
    ...recordInput,
    placement: linkedPlacementRecordOf(placement),
    resultingPlacement:
      recordInput.resultingPlacement === null
        ? null
        : linkedPlacementRecordOf(recordInput.resultingPlacement),
  };

  return Result.flatMap(
    decodeRowResult(changeRequestRecordSchema, record),
    (decoded) =>
      Result.map(
        Result.all({
          placement: linkedPlacementFactOf(placement),
          resultingPlacement:
            recordInput.resultingPlacement === null
              ? Result.succeed(null)
              : linkedPlacementFactOf(recordInput.resultingPlacement),
        }),
        ({ placement: placementFact, resultingPlacement }) =>
          ({
            carryOverMinutesApproved: decoded.carryOverMinutesApproved,
            createdAt: decoded.createdAt.toISOString(),
            decidedAt: isoOf(decoded.decidedAt),
            id: decoded.id.toString(),
            placement: placementFact,
            reason: decoded.reason,
            requestedByName: decoded.requestedBy?.name ?? null,
            requestType: decoded.requestType,
            resultingPlacement,
            reviewerName: decoded.reviewer?.name ?? null,
            slug: decoded.slug,
            status: decoded.status,
          }) satisfies OjtPlacementChangeFacts
      )
  );
};

const detailPlacementQuery = (client: PrismaDatabaseClient) =>
  client.orm.public.Placement.select(
    "carryOverMinutes",
    "completedAt",
    "confirmedAt",
    "deployedAt",
    "endReason",
    "endedAt",
    "id",
    "officialCompletionDate",
    "officialStartDate",
    "positionTitle",
    "requiredHoursSnapshot",
    "schedule",
    "slug",
    "source",
    "status",
    "supervisorContact",
    "supervisorName",
    "workArrangement",
    "workLocation"
  )
    .include("adviser")
    .include("company")
    .include("program")
    .include("section")
    .include("student")
    .include(
      "certificateReceipts",
      (receipt: IncludeRefinement<"CertificateReceipt">) =>
        receipt.orderBy((row) => row.id.desc()).limit(1)
    )
    .include(
      "documentSubmissions",
      (submission: IncludeRefinement<"DocumentSubmission">) =>
        submission
          .orderBy((row) => row.id.asc())
          .include(
            "approvedVersion",
            (version: IncludeRefinement<"DocumentSubmissionVersion">) =>
              version.include("file")
          )
          .include(
            "documentSubmissionVersions",
            (version: IncludeRefinement<"DocumentSubmissionVersion">) =>
              version
                .where({ isCurrent: true })
                .orderBy((row) => row.versionNo.desc())
                .limit(1)
                .include("file")
          )
          .include("requirement")
    )
    .include("timeRecords", (timeRecord: IncludeRefinement<"TimeRecord">) =>
      timeRecord
        .orderBy([
          (row) => row.workDate.asc(),
          (row) => row.timeIn.asc(),
          (row) => row.id.asc(),
        ])
        .include("revisionOf")
    )
    .include("weeklyReports", (report: IncludeRefinement<"WeeklyReport">) =>
      report
        .orderBy([(row) => row.weekStartDate.asc(), (row) => row.id.asc()])
        .include("supportingFile")
    );

type DetailPlacementRecord = ResultType<
  ReturnType<typeof detailPlacementQuery>
>;

type DetailTimeRecord = Schema.Schema.Type<typeof detailTimeRecordSchema>;

type DetailWeeklyReport = Schema.Schema.Type<typeof detailWeeklyReportSchema>;

type DetailSubmission = Schema.Schema.Type<typeof detailSubmissionSchema>;

const detailRecordOf = (row: DetailPlacementRecord) => ({
  ...row,
  officialCompletionDate: nullableDateOf(row.officialCompletionDate),
  officialStartDate: nullableDateOf(row.officialStartDate),
  timeRecords: row.timeRecords.map((timeRecord) => ({
    ...timeRecord,
    workDate: dateOf(timeRecord.workDate),
    revisionOf:
      timeRecord.revisionOf === null
        ? null
        : {
            ...timeRecord.revisionOf,
            workDate: dateOf(timeRecord.revisionOf.workDate),
          },
  })),
  weeklyReports: row.weeklyReports.map((report) => ({
    ...report,
    weekStartDate: dateOf(report.weekStartDate),
    weekEndDate: dateOf(report.weekEndDate),
  })),
});

const documentFileFactOf = (
  file: {
    originalFilename: string;
    sizeBytes: bigint;
    slug: string;
  } | null
) =>
  file === null
    ? null
    : {
        documentId: file.slug,
        fileName: file.originalFilename,
        sizeBytes: Number(file.sizeBytes),
      };

const timeRecordFactOf = (record: DetailTimeRecord) =>
  ({
    breakMinutes: record.breakMinutes,
    createdAt: record.createdAt.toISOString(),
    id: record.id.toString(),
    renderedMinutes: record.renderedMinutes,
    reviewReason: record.reviewReason,
    reviewedAt: isoOf(record.reviewedAt),
    revisionOf:
      record.revisionOf === null
        ? null
        : {
            renderedMinutes: record.revisionOf.renderedMinutes,
            reviewReason: record.revisionOf.reviewReason,
            slug: record.revisionOf.slug,
            status: record.revisionOf.status,
            workDate: requiredDateKeyOf(record.revisionOf.workDate),
          },
    slug: record.slug,
    status: record.status,
    submittedAt: isoOf(record.submittedAt),
    timeIn: record.timeIn.toISOString(),
    timeOut: record.timeOut.toISOString(),
    workDate: requiredDateKeyOf(record.workDate),
  }) satisfies OjtTimeRecordFacts;

const weeklyReportFactOf = (record: DetailWeeklyReport) =>
  ({
    hasFile: record.supportingFileId !== null,
    reviewFeedback: record.reviewFeedback,
    reviewedAt: isoOf(record.reviewedAt),
    slug: record.slug,
    status: record.status,
    submittedAt: isoOf(record.submittedAt),
    supportingFile: documentFileFactOf(record.supportingFile),
    weekEndDate: requiredDateKeyOf(record.weekEndDate),
    weekStartDate: requiredDateKeyOf(record.weekStartDate),
  }) satisfies OjtWeeklyReportFacts;

const submissionFactOf = (record: DetailSubmission) => ({
  approvedFile: documentFileFactOf(record.approvedVersion?.file ?? null),
  currentFile: documentFileFactOf(
    record.documentSubmissionVersions[0]?.file ?? null
  ),
  feedback: record.reviewFeedback,
  id: record.id.toString(),
  isRequired: record.requirement.isRequired,
  requirementName: record.requirement.name,
  requirementSlug: record.requirement.slug,
  reviewedAt: isoOf(record.reviewedAt),
  stage: record.requirement.stage,
  status: record.status,
  submittedAt: isoOf(record.submittedAt),
});

const emptyHours: HoursTotals = { approvedMinutes: 0, pendingMinutes: 0 };

const detailFactOf = (input: {
  changeRequests: ChangeRequestRecord[];
  record: DetailPlacementRecord;
  priorHours: Map<bigint, HoursTotals>;
  priorRecords: OverviewPlacementRecord[];
}) => {
  const recordResult = decodeRowResult(
    detailPlacementRecordSchema,
    detailRecordOf(input.record)
  );

  if (Result.isFailure(recordResult)) {
    return Result.fail(recordResult.failure);
  }

  const record = recordResult.success;

  const hoursResult = hoursFromRows(record.timeRecords);

  if (Result.isFailure(hoursResult)) {
    return Result.fail(hoursResult.failure);
  }

  const hours = hoursResult.success;

  return Result.map(
    Result.all({
      changeRequests: Result.all(
        input.changeRequests.map(changeRequestFactOf)
      ).pipe(
        Result.map((rows) =>
          rows.filter((row): row is NonNullable<typeof row> => row !== null)
        )
      ),
      priorPlacements: Result.all(
        input.priorRecords.map((prior) =>
          overviewFactOf(prior, input.priorHours.get(prior.id) ?? emptyHours)
        )
      ),
    }),
    ({ changeRequests, priorPlacements }) =>
      ({
        adviserName: record.adviser?.name ?? "",
        approvedMinutes: hours.approvedMinutes,
        carryOverMinutes: record.carryOverMinutes,
        certificateReceipt: record.certificateReceipts[0]
          ? {
              certifiedHours: record.certificateReceipts[0].certifiedHours,
              receivedAt:
                record.certificateReceipts[0].receivedAt.toISOString(),
            }
          : null,
        changeRequests,
        companyName: record.company.registeredName,
        completedAt: isoOf(record.completedAt),
        confirmedAt: record.confirmedAt.toISOString(),
        deployedAt: isoOf(record.deployedAt),
        documentSubmissions: record.documentSubmissions.map(submissionFactOf),
        endReason: record.endReason,
        endedAt: isoOf(record.endedAt),
        id: record.id.toString(),
        officialCompletionDate: dateKeyOf(record.officialCompletionDate),
        officialStartDate: dateKeyOf(record.officialStartDate),
        pendingMinutes: hours.pendingMinutes,
        positionTitle: record.positionTitle,
        priorPlacements,
        programCode: record.program.abbreviation,
        programName: record.program.name,
        requiredHoursSnapshot: record.requiredHoursSnapshot,
        schedule: record.schedule,
        sectionName: record.section?.generatedName ?? null,
        slug: record.slug,
        source: record.source === "external" ? "external" : "portal",
        status: record.status,
        studentName: record.student.name,
        supervisorContact: record.supervisorContact,
        supervisorName: record.supervisorName,
        timeRecords: record.timeRecords.map(timeRecordFactOf),
        weeklyReports: record.weeklyReports.map(weeklyReportFactOf),
        workArrangement: record.workArrangement ?? null,
        workLocation: record.workLocation,
      }) satisfies OjtRecordsDetailFacts
  );
};

const groupedHoursOf = (
  rows: readonly {
    placementId: bigint;
    renderedMinutes: number | null;
    status: string;
  }[]
) =>
  hoursFromGrouped(
    rows.map((row) => ({
      _sum: { renderedMinutes: row.renderedMinutes },
      placementId: row.placementId,
      status: row.status,
    }))
  );

const buildPrismaOjtRecordsRepository = (db: Database) =>
  ({
    readStudentRecordsDetail: (input) =>
      dbResultCall("read_placement_records", async () => {
        const studentId = toBigIntId(input.userId);

        if (studentId === null) {
          return Result.succeed(null);
        }

        const record = await detailPlacementQuery(db)
          .where({ slug: input.placementSlug, studentId })
          .first();

        if (record === null) {
          return Result.succeed(null);
        }

        const changeRequestQueryResult = changeRequestQuery(db)
          .orderBy([(row) => row.createdAt.desc(), (row) => row.id.desc()])
          .where((row) =>
            or(
              row.placementId.eq(record.id),
              row.resultingPlacementId.eq(record.id)
            )
          )
          .all();

        const priorRecordQueryResult = overviewPlacementQuery(db)
          .orderBy([(row) => row.confirmedAt.desc(), (row) => row.id.desc()])
          .where({ studentId })
          .where((row) => row.id.neq(record.id))
          .all();

        const [changeRequestRows, priorRecordRows] = await Promise.all([
          changeRequestQueryResult,
          priorRecordQueryResult,
        ]);

        const priorIds = priorRecordRows.map((prior) => prior.id);

        const grouped =
          priorIds.length === 0
            ? []
            : await db.orm.public.TimeRecord.where((row) =>
                row.placementId.in(priorIds)
              )
                .groupBy("placementId", "status")
                .aggregate((aggregate) => ({
                  renderedMinutes: aggregate.sum("renderedMinutes"),
                }));

        return Result.flatMap(groupedHoursOf(grouped), (priorHours) =>
          detailFactOf({
            changeRequests: changeRequestRows,
            priorHours,
            priorRecords: priorRecordRows,
            record,
          })
        );
      }),
    readStudentRecordsOverview: (input) =>
      dbResultCall("read_ojt_records", async () => {
        const studentId = toBigIntId(input.userId);

        if (studentId === null) {
          return Result.succeed({
            placements: [],
            studentName: "",
          } satisfies OjtRecordsOverviewFacts);
        }

        const studentQueryResult = db.orm.public.User.select("name")
          .where({ id: studentId })
          .first();

        const recordsQueryResult = overviewPlacementQuery(db)
          .orderBy([(row) => row.confirmedAt.desc(), (row) => row.id.desc()])
          .where({ studentId })
          .all();

        const groupedQueryResult = db.orm.public.TimeRecord.where({ studentId })
          .groupBy("placementId", "status")
          .aggregate((aggregate) => ({
            renderedMinutes: aggregate.sum("renderedMinutes"),
          }));

        const [student, records, grouped] = await Promise.all([
          studentQueryResult,
          recordsQueryResult,
          groupedQueryResult,
        ]);

        return Result.flatMap(groupedHoursOf(grouped), (hours) => {
          const studentRowResult =
            student === null
              ? Result.succeed(null)
              : decodeRowResult(nameRowSchema, student);

          const studentNameResult = Result.all({ studentRowResult }).pipe(
            Result.map(({ studentRowResult: row }) => row?.name ?? "")
          );

          return Result.map(
            Result.all({
              placements: Result.all(
                records.map((record) =>
                  overviewFactOf(record, hours.get(record.id) ?? emptyHours)
                )
              ),
              studentName: studentNameResult,
            }),
            (value) => value satisfies OjtRecordsOverviewFacts
          );
        });
      }),
  }) satisfies Parameters<typeof OjtRecordsRepository.of>[0];

export const createPrismaOjtRecordsRepository = () =>
  repositoryOnActiveDatabase(buildPrismaOjtRecordsRepository);
