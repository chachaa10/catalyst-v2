import type { Database, DatabaseClient } from "@catalyst-v2/db";
import type { ResultType } from "@prisma/orm-postgres/components/runtime";
import { and } from "@prisma/orm-postgres/orm-client";
import { placementNotFoundError } from "@core/modules/placements/application/placement-errors";
import type { RecordsPlacementRepository } from "@core/modules/placements/application/ports/records-placement-repository";
import type {
  RequirementDeadlineFact,
  StudentRecordsPlacementFacts,
  StudentScheduleFacts,
  WeeklyReportFact,
} from "@core/modules/placements/domain/records-placement-view";
import { toBigIntId } from "@core/shared/keys";
import type { RowDecodeError } from "@core/shared/persistence-row";
import { decodeRowResult, liftRowResult } from "@core/shared/persistence-row";
import { repositoryOnActiveDatabase } from "@core/shared/transaction";
import { Effect, Result } from "effect";

import { asPlacementError } from "./persistence-errors";
import {
  enrollmentMatchRowSchema,
  recordsPlacementRecordSchema,
  recordsSchedulePlacementSchema,
  requirementRecordSchema,
  weeklyReportSummaryRowSchema,
} from "./placements-row-schemas";

const ongoingStatuses = [
  "pending_requirements",
  "pending_deployment",
  "active",
  "inactive",
  "pending_completion_review",
] as const;

const terminalStatuses = ["completed", "cancelled", "terminated"] as const;

const requireRelation = <T>(value: T | null): T => {
  if (value === null) {
    throw placementNotFoundError("placement");
  }

  return value;
};

const parseDate = (value: string | Date | null | undefined) => {
  if (value === null || value === undefined) {
    return null;
  }

  return value instanceof Date ? value : new Date(`${value}T00:00:00.000Z`);
};

const dateKeyOf = (value: string | Date) =>
  value instanceof Date ? value.toISOString().slice(0, 10) : value.slice(0, 10);

const nullableDateKeyOf = (value: string | Date | null | undefined) =>
  value === null || value === undefined ? null : dateKeyOf(value);

const isoOf = (value: Date | null | undefined) =>
  value === null || value === undefined ? null : value.toISOString();

type PlacementDatabaseReason = Parameters<typeof asPlacementError>[1];

const decode = <A>(
  reason: PlacementDatabaseReason,
  result: Result.Result<A, RowDecodeError>
) => liftRowResult(result, (cause) => asPlacementError(cause, reason));

const dbResultCall = <A>(
  reason: PlacementDatabaseReason,
  run: () => Promise<Result.Result<A, RowDecodeError>>
) =>
  Effect.gen(function* dbResultCallEffect() {
    const result = yield* Effect.tryPromise({
      catch: (cause) => asPlacementError(cause, reason),
      try: run,
    });

    return yield* decode(reason, result);
  });

const placementQuery = (client: DatabaseClient) =>
  client.orm.public.Placement
    .select(
      "carryOverMinutes",
      "completedAt",
      "confirmedAt",
      "deployedAt",
      "endedAt",
      "endReason",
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
    .include("adviser", (user) => user.select("name"))
    .include("company", (company) => company.select("registeredName"))
    .include("program", (program) =>
      program.select("abbreviation", "name")
    )
    .include("section", (section) => section.select("generatedName"))
    .include("timeRecords", (timeRecord) =>
      timeRecord.select("renderedMinutes", "status")
    )
    .include("documentSubmissions", (submission) =>
      submission
        .orderBy((s) => s.createdAt.desc())
        .limit(1)
        .where((s) =>
          s.requirement.some((requirement) =>
            requirement.slug.like("clearance-folder%")
          )
        )
        .select("reviewFeedback", "reviewedAt", "status", "submittedAt")
        .include("documentSubmissionVersions", (version) =>
          version.orderBy((v) => v.versionNo.desc()).limit(1).select("versionNo")
        )
    );

type PlacementRecord = ResultType<ReturnType<typeof placementQuery>>;

const findCurrentPlacement = async (db: Database, studentId: bigint) =>
  (await placementQuery(db)
    .orderBy((placement) => placement.confirmedAt.desc())
    .where((placement) =>
      and(
        placement.status.in([...ongoingStatuses]),
        placement.studentId.eq(studentId)
      )
    )
    .first()) ??
  (await placementQuery(db)
    .orderBy((placement) => placement.confirmedAt.desc())
    .where((placement) =>
      and(
        placement.status.in([...terminalStatuses]),
        placement.studentId.eq(studentId)
      )
    )
    .first());

const hoursOf = (record: {
  timeRecords: readonly {
    renderedMinutes: number | null;
    status: string;
  }[];
}) => {
  let approvedMinutes = 0;
  let pendingMinutes = 0;

  for (const row of record.timeRecords) {
    const minutes = row.renderedMinutes ?? 0;

    if (row.status === "approved") {
      approvedMinutes += minutes;
    } else if (row.status === "submitted") {
      pendingMinutes += minutes;
    }
  }

  return { approvedMinutes, pendingMinutes };
};

const factsOf = (recordInput: PlacementRecord) =>
  Result.map(
    decodeRowResult(recordsPlacementRecordSchema, {
      ...recordInput,
      company: requireRelation(recordInput.company),
      officialCompletionDate: parseDate(recordInput.officialCompletionDate),
      officialStartDate: parseDate(recordInput.officialStartDate),
      program: requireRelation(recordInput.program),
    }),
    (record) => {
      const [submission] = record.documentSubmissions;
      const hours = hoursOf(record);
      const latestVersion = submission?.documentSubmissionVersions[0];

      return {
        adviserName: record.adviser?.name ?? "",
        approvedMinutes: hours.approvedMinutes,
        carryOverMinutes: record.carryOverMinutes,
        clearanceSubmission:
          submission === undefined
            ? null
            : {
                reviewFeedback: submission.reviewFeedback,
                reviewedAt: isoOf(submission.reviewedAt),
                revision: latestVersion?.versionNo ?? null,
                status: submission.status,
                submittedAt: isoOf(submission.submittedAt),
              },
        companyName: record.company.registeredName,
        completedAt: isoOf(record.completedAt),
        confirmedAt: record.confirmedAt.toISOString(),
        deployedAt: isoOf(record.deployedAt),
        endedAt: isoOf(record.endedAt),
        endReason: record.endReason,
        officialCompletionDate: nullableDateKeyOf(
          record.officialCompletionDate
        ),
        officialStartDate: nullableDateKeyOf(record.officialStartDate),
        pendingMinutes: hours.pendingMinutes,
        positionTitle: record.positionTitle,
        programCode: record.program.abbreviation,
        programName: record.program.name,
        requiredHoursSnapshot: record.requiredHoursSnapshot,
        schedule: record.schedule,
        sectionName: record.section?.generatedName ?? null,
        slug: record.slug,
        source: record.source === "external" ? "external" : "portal",
        status: record.status,
        supervisorContact: record.supervisorContact,
        supervisorName: record.supervisorName,
        workArrangement: record.workArrangement ?? null,
        workLocation: record.workLocation,
      } satisfies StudentRecordsPlacementFacts;
    }
  );

const schedulePlacementQuery = (client: DatabaseClient) =>
  client.orm.public.Placement
    .select(
      "id",
      "officialCompletionDate",
      "officialStartDate",
      "slug"
    )
    .include("company", (company) => company.select("registeredName"));

type SchedulePlacementRecord = ResultType<
  ReturnType<typeof schedulePlacementQuery>
>;

const findSchedulePlacement = async (db: Database, studentId: bigint) =>
  (await schedulePlacementQuery(db)
    .orderBy((placement) => placement.confirmedAt.desc())
    .where((placement) =>
      and(
        placement.status.in([...ongoingStatuses]),
        placement.studentId.eq(studentId)
      )
    )
    .first()) ??
  (await schedulePlacementQuery(db)
    .orderBy((placement) => placement.confirmedAt.desc())
    .where((placement) =>
      and(
        placement.status.in([...terminalStatuses]),
        placement.studentId.eq(studentId)
      )
    )
    .first());

const placementSummaryOf = (recordInput: SchedulePlacementRecord) =>
  Result.map(
    decodeRowResult(recordsSchedulePlacementSchema, {
      ...recordInput,
      company: requireRelation(recordInput.company),
      officialCompletionDate: parseDate(recordInput.officialCompletionDate),
      officialStartDate: parseDate(recordInput.officialStartDate),
    }),
    (record) => ({
      companyName: record.company.registeredName,
      officialCompletionDate: nullableDateKeyOf(record.officialCompletionDate),
      officialStartDate: nullableDateKeyOf(record.officialStartDate),
      slug: record.slug,
    })
  );

const requirementQuery = (client: DatabaseClient) =>
  client.orm.public.Requirement.select(
    "deadline",
    "name",
    "scopeProgramId",
    "scopeSectionId",
    "scopeTermId",
    "scopeYearLevel",
    "slug",
    "stage"
  );

const matchesRequirementScope = (
  record: {
    scopeProgramId: bigint | null;
    scopeSectionId: bigint | null;
    scopeTermId: bigint | null;
    scopeYearLevel: number | null;
  },
  enrollment: {
    programId: bigint;
    sectionId: bigint | null;
    termId: bigint;
    yearLevel: number;
  }
) =>
  (record.scopeTermId === null || record.scopeTermId === enrollment.termId) &&
  (record.scopeProgramId === null ||
    record.scopeProgramId === enrollment.programId) &&
  (record.scopeYearLevel === null ||
    record.scopeYearLevel === enrollment.yearLevel) &&
  (record.scopeSectionId === null ||
    record.scopeSectionId === enrollment.sectionId);

const internalRequirementPrefixes = ["clearance-folder-", "narrative-report-"];

const requirementDeadlinesFor: (
  db: Database,
  studentId: bigint
) => Promise<Result.Result<RequirementDeadlineFact[], RowDecodeError>> = async (
  db: Database,
  studentId: bigint
) => {
  const enrollmentRows = await db.orm.public.Enrollment
    .select("programId", "sectionId", "termId", "yearLevel")
    .where({ status: "enrolled", studentId })
    .all();

  const enrollmentsResult = Result.all(
    enrollmentRows.map((row) => decodeRowResult(enrollmentMatchRowSchema, row))
  );

  if (Result.isFailure(enrollmentsResult)) {
    return Result.fail(enrollmentsResult.failure);
  }

  const enrollments = enrollmentsResult.success;

  if (enrollments.length === 0) {
    return Result.succeed<RequirementDeadlineFact[]>([]);
  }

  const requirementRows = await requirementQuery(db)
    .orderBy((requirement) => requirement.deadline.asc())
    .where((requirement) =>
      and(
        requirement.deadline.isNotNull(),
        requirement.isCurrent.eq(true),
        requirement.status.eq("active")
      )
    )
    .all();

  return Result.map(
    Result.all(
      requirementRows.map((row) =>
        decodeRowResult(requirementRecordSchema, {
          ...row,
          deadline: parseDate(row.deadline),
        })
      )
    ),
    (records) =>
      records.flatMap((record) => {
        if (
          record.deadline === null ||
          internalRequirementPrefixes.some((prefix) =>
            record.slug.startsWith(prefix)
          ) ||
          !enrollments.some((enrollment) =>
            matchesRequirementScope(record, enrollment)
          )
        ) {
          return [];
        }

        return [
          {
            deadline: dateKeyOf(record.deadline),
            name: record.name,
            slug: record.slug,
            stage: record.stage,
          },
        ];
      }) satisfies RequirementDeadlineFact[]
  );
};

const weeklyReportsFor: (
  db: Database,
  placementId: bigint
) => Promise<Result.Result<WeeklyReportFact[], RowDecodeError>> = async (
  db: Database,
  placementId: bigint
) => {
  const reportRows = await db.orm.public.WeeklyReport
    .select("slug", "status", "weekEndDate", "weekStartDate")
    .orderBy((report) => report.weekEndDate.asc())
    .where({ placementId })
    .all();

  return Result.map(
    Result.all(
      reportRows.map((row) =>
        decodeRowResult(weeklyReportSummaryRowSchema, {
          ...row,
          weekEndDate: requireRelation(parseDate(row.weekEndDate)),
          weekStartDate: requireRelation(parseDate(row.weekStartDate)),
        })
      )
    ),
    (records) =>
      records.map((record) => ({
        slug: record.slug,
        status: record.status,
        weekEndDate: dateKeyOf(record.weekEndDate),
        weekStartDate: dateKeyOf(record.weekStartDate),
      })) satisfies WeeklyReportFact[]
  );
};

const buildPrismaRecordsPlacementRepository = (db: Database) =>
  ({
    readStudentPlacement: (input) =>
      dbResultCall("read_placement", async () => {
        const studentId = toBigIntId(input.userId);

        if (studentId === null) {
          return Result.succeed(null);
        }

        const record = await findCurrentPlacement(db, studentId);

        return record === null ? Result.succeed(null) : factsOf(record);
      }),
    readStudentSchedule: (input) =>
      dbResultCall("read_schedule", async () => {
        const studentId = toBigIntId(input.userId);

        if (studentId === null) {
          return Result.succeed<StudentScheduleFacts>({
            placement: null,
            requirementDeadlines: [],
            weeklyReports: [],
          });
        }

        const [placementRecord, requirementDeadlines] = await Promise.all([
          findSchedulePlacement(db, studentId),
          requirementDeadlinesFor(db, studentId),
        ]);

        const weeklyReportsResult =
          placementRecord === null
            ? Result.succeed<WeeklyReportFact[]>([])
            : await weeklyReportsFor(db, placementRecord.id);

        return requirementDeadlines.pipe(
          Result.flatMap((deadlines) =>
            weeklyReportsResult.pipe(
              Result.flatMap((weeklyReports) =>
                placementRecord === null
                  ? Result.succeed<StudentScheduleFacts>({
                      placement: null,
                      requirementDeadlines: deadlines,
                      weeklyReports,
                    })
                  : placementSummaryOf(placementRecord).pipe(
                      Result.map(
                        (placement) =>
                          ({
                            placement,
                            requirementDeadlines: deadlines,
                            weeklyReports,
                          }) satisfies StudentScheduleFacts
                      )
                    )
              )
            )
          )
        );
      }),
  }) satisfies Parameters<typeof RecordsPlacementRepository.of>[0];

export const createPrismaRecordsPlacementRepository = () =>
  repositoryOnActiveDatabase(buildPrismaRecordsPlacementRepository);
