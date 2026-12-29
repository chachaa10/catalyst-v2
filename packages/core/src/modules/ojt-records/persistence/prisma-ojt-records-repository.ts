import type { Database } from "@catalyst-v2/db";
import type { Prisma } from "@catalyst-v2/db/generated";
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
import { Effect, Result } from "effect";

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

const isoOf = (value: Date | null | undefined) =>
  value === null || value === undefined ? null : value.toISOString();

const dateKeyOf = (value: Date | null | undefined) =>
  value === null || value === undefined
    ? null
    : value.toISOString().slice(0, 10);

const requiredDateKeyOf = (value: Date) => value.toISOString().slice(0, 10);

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

const overviewPlacementSelect = {
  adviser: { select: { name: true } },
  carryOverMinutes: true,
  company: { select: { registeredName: true } },
  completedAt: true,
  confirmedAt: true,
  deployedAt: true,
  endReason: true,
  endedAt: true,
  id: true,
  officialCompletionDate: true,
  officialStartDate: true,
  positionTitle: true,
  program: { select: { abbreviation: true, name: true } },
  requiredHoursSnapshot: true,
  section: { select: { generatedName: true } },
  slug: true,
  source: true,
  status: true,
} as const;

type OverviewPlacementRecord = Prisma.PlacementGetPayload<{
  select: typeof overviewPlacementSelect;
}>;

interface HoursTotals {
  approvedMinutes: number;
  pendingMinutes: number;
}

const overviewFactOf = (
  recordInput: OverviewPlacementRecord,
  hours: HoursTotals
) =>
  Result.map(
    decodeRowResult(overviewPlacementRecordSchema, recordInput),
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

const linkedPlacementSelect = {
  company: { select: { registeredName: true } },
  officialCompletionDate: true,
  officialStartDate: true,
  positionTitle: true,
  slug: true,
  status: true,
} as const;

type LinkedPlacementRecord = Prisma.PlacementGetPayload<{
  select: typeof linkedPlacementSelect;
}>;

const linkedPlacementFactOf = (recordInput: LinkedPlacementRecord) =>
  Result.map(
    decodeRowResult(linkedPlacementRecordSchema, recordInput),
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

const changeRequestSelect = {
  carryOverMinutesApproved: true,
  createdAt: true,
  decidedAt: true,
  id: true,
  placement: { select: linkedPlacementSelect },
  reason: true,
  requestedBy: { select: { name: true } },
  requestType: true,
  resultingPlacement: { select: linkedPlacementSelect },
  reviewer: { select: { name: true } },
  slug: true,
  status: true,
} as const;

type ChangeRequestRecord = Prisma.PlacementChangeRequestGetPayload<{
  select: typeof changeRequestSelect;
}>;

const changeRequestFactOf = (recordInput: ChangeRequestRecord) =>
  Result.flatMap(
    decodeRowResult(changeRequestRecordSchema, recordInput),
    (record) =>
      Result.map(
        Result.all({
          placement: linkedPlacementFactOf(record.placement),
          resultingPlacement:
            record.resultingPlacement === null
              ? Result.succeed(null)
              : linkedPlacementFactOf(record.resultingPlacement),
        }),
        ({ placement, resultingPlacement }) =>
          ({
            carryOverMinutesApproved: record.carryOverMinutesApproved,
            createdAt: record.createdAt.toISOString(),
            decidedAt: isoOf(record.decidedAt),
            id: record.id.toString(),
            placement,
            reason: record.reason,
            requestedByName: record.requestedBy?.name ?? null,
            requestType: record.requestType,
            resultingPlacement,
            reviewerName: record.reviewer?.name ?? null,
            slug: record.slug,
            status: record.status,
          }) satisfies OjtPlacementChangeFacts
      )
  );

const detailTimeRecordOrderBy: Prisma.TimeRecordOrderByWithRelationInput[] = [
  { workDate: "asc" },
  { timeIn: "asc" },
  { id: "asc" },
];

const detailWeeklyReportOrderBy: Prisma.WeeklyReportOrderByWithRelationInput[] =
  [{ weekStartDate: "asc" }, { id: "asc" }];

const detailPlacementSelect = {
  adviser: { select: { name: true } },
  carryOverMinutes: true,
  company: { select: { registeredName: true } },
  completedAt: true,
  confirmedAt: true,
  deployedAt: true,
  certificateReceipts: {
    orderBy: { id: "desc" },
    take: 1,
    select: { certifiedHours: true, receivedAt: true },
  },
  documentSubmissions: {
    orderBy: { id: "asc" as const },
    select: {
      approvedVersion: {
        select: {
          file: {
            select: { originalFilename: true, sizeBytes: true, slug: true },
          },
        },
      },
      documentSubmissionVersions: {
        orderBy: { versionNo: "desc" as const },
        select: {
          file: {
            select: { originalFilename: true, sizeBytes: true, slug: true },
          },
        },
        take: 1,
        where: { isCurrent: true },
      },
      id: true,
      requirement: {
        select: { isRequired: true, name: true, slug: true, stage: true },
      },
      reviewFeedback: true,
      reviewedAt: true,
      status: true,
      submittedAt: true,
    },
  },
  endReason: true,
  endedAt: true,
  id: true,
  officialCompletionDate: true,
  officialStartDate: true,
  positionTitle: true,
  program: { select: { abbreviation: true, name: true } },
  requiredHoursSnapshot: true,
  schedule: true,
  section: { select: { generatedName: true } },
  slug: true,
  source: true,
  status: true,
  student: { select: { name: true } },
  supervisorContact: true,
  supervisorName: true,
  timeRecords: {
    orderBy: detailTimeRecordOrderBy,
    select: {
      breakMinutes: true,
      createdAt: true,
      id: true,
      renderedMinutes: true,
      reviewReason: true,
      reviewedAt: true,
      revisionOf: {
        select: {
          renderedMinutes: true,
          reviewReason: true,
          slug: true,
          status: true,
          workDate: true,
        },
      },
      slug: true,
      status: true,
      submittedAt: true,
      timeIn: true,
      timeOut: true,
      workDate: true,
    },
  },
  weeklyReports: {
    orderBy: detailWeeklyReportOrderBy,
    select: {
      reviewFeedback: true,
      reviewedAt: true,
      slug: true,
      status: true,
      submittedAt: true,
      supportingFile: {
        select: { originalFilename: true, sizeBytes: true, slug: true },
      },
      supportingFileId: true,
      weekEndDate: true,
      weekStartDate: true,
    },
  },
  workArrangement: true,
  workLocation: true,
} as const;

type DetailPlacementRecord = Prisma.PlacementGetPayload<{
  select: typeof detailPlacementSelect;
}>;

type DetailTimeRecord = DetailPlacementRecord["timeRecords"][number];

type DetailWeeklyReport = DetailPlacementRecord["weeklyReports"][number];

type DetailSubmission = DetailPlacementRecord["documentSubmissions"][number];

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
    input.record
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
      changeRequests: Result.all(input.changeRequests.map(changeRequestFactOf)),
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

const buildPrismaOjtRecordsRepository = (db: Database) =>
  ({
    readStudentRecordsDetail: (input) =>
      dbResultCall("read_placement_records", async () => {
        const studentId = toBigIntId(input.userId);

        if (studentId === null) {
          return Result.succeed(null);
        }

        const record = await db.placement.findFirst({
          select: detailPlacementSelect,
          where: { slug: input.placementSlug, studentId },
        });

        if (record === null) {
          return Result.succeed(null);
        }

        const [changeRequestRows, priorRecordRows] = await Promise.all([
          db.placementChangeRequest.findMany({
            orderBy: [{ createdAt: "desc" }, { id: "desc" }],
            select: changeRequestSelect,
            where: {
              OR: [
                { placementId: record.id },
                { resultingPlacementId: record.id },
              ],
            },
          }),
          db.placement.findMany({
            orderBy: [{ confirmedAt: "desc" }, { id: "desc" }],
            select: overviewPlacementSelect,
            where: { id: { not: record.id }, studentId },
          }),
        ]);

        const priorIds = priorRecordRows.map((prior) => prior.id);

        const grouped =
          priorIds.length === 0
            ? []
            : await db.timeRecord.groupBy({
                _sum: { renderedMinutes: true },
                by: ["placementId", "status"],
                where: { placementId: { in: priorIds } },
              });

        return Result.flatMap(hoursFromGrouped(grouped), (priorHours) =>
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

        const [student, records, grouped] = await Promise.all([
          db.user.findUnique({
            select: { name: true },
            where: { id: studentId },
          }),
          db.placement.findMany({
            orderBy: [{ confirmedAt: "desc" }, { id: "desc" }],
            select: overviewPlacementSelect,
            where: { studentId },
          }),
          db.timeRecord.groupBy({
            _sum: { renderedMinutes: true },
            by: ["placementId", "status"],
            where: { studentId },
          }),
        ]);

        return Result.flatMap(hoursFromGrouped(grouped), (hours) => {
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
