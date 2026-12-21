import type { Database } from "@catalyst-v2/db";
import type { Prisma } from "@catalyst-v2/db/generated";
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

const dateKeyOf = (value: Date) => value.toISOString().slice(0, 10);

const nullableDateKeyOf = (value: Date | null | undefined) =>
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

const placementSelect = {
  adviser: { select: { name: true } },
  carryOverMinutes: true,
  company: { select: { registeredName: true } },
  completedAt: true,
  confirmedAt: true,
  deployedAt: true,
  documentSubmissions: {
    orderBy: { createdAt: "desc" as const },
    select: {
      documentSubmissionVersions: {
        orderBy: { versionNo: "desc" as const },
        select: { versionNo: true },
        take: 1,
      },
      reviewFeedback: true,
      reviewedAt: true,
      status: true,
      submittedAt: true,
    },
    take: 1,
    where: { requirement: { slug: { startsWith: "clearance-folder" } } },
  },
  endedAt: true,
  endReason: true,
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
  supervisorContact: true,
  supervisorName: true,
  timeRecords: {
    select: { renderedMinutes: true, status: true },
  },
  workArrangement: true,
  workLocation: true,
} as const;

type PlacementRecord = Prisma.PlacementGetPayload<{
  select: typeof placementSelect;
}>;

const findCurrentPlacement = async (db: Database, studentId: bigint) =>
  (await db.placement.findFirst({
    orderBy: { confirmedAt: "desc" },
    select: placementSelect,
    where: { status: { in: [...ongoingStatuses] }, studentId },
  })) ??
  (await db.placement.findFirst({
    orderBy: { confirmedAt: "desc" },
    select: placementSelect,
    where: { status: { in: [...terminalStatuses] }, studentId },
  }));

const hoursOf = (record: PlacementRecord) => {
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
    decodeRowResult(recordsPlacementRecordSchema, recordInput),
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

const schedulePlacementSelect = {
  company: { select: { registeredName: true } },
  id: true,
  officialCompletionDate: true,
  officialStartDate: true,
  slug: true,
} as const;

type SchedulePlacementRecord = Prisma.PlacementGetPayload<{
  select: typeof schedulePlacementSelect;
}>;

const findSchedulePlacement = async (db: Database, studentId: bigint) =>
  (await db.placement.findFirst({
    orderBy: { confirmedAt: "desc" },
    select: schedulePlacementSelect,
    where: { status: { in: [...ongoingStatuses] }, studentId },
  })) ??
  (await db.placement.findFirst({
    orderBy: { confirmedAt: "desc" },
    select: schedulePlacementSelect,
    where: { status: { in: [...terminalStatuses] }, studentId },
  }));

const placementSummaryOf = (recordInput: SchedulePlacementRecord) =>
  Result.map(
    decodeRowResult(recordsSchedulePlacementSchema, recordInput),
    (record) => ({
      companyName: record.company.registeredName,
      officialCompletionDate: nullableDateKeyOf(record.officialCompletionDate),
      officialStartDate: nullableDateKeyOf(record.officialStartDate),
      slug: record.slug,
    })
  );

const requirementSelect = {
  deadline: true,
  name: true,
  scopeProgramId: true,
  scopeSectionId: true,
  scopeTermId: true,
  scopeYearLevel: true,
  slug: true,
  stage: true,
} as const;

type RequirementRecord = Prisma.RequirementGetPayload<{
  select: typeof requirementSelect;
}>;

const matchesRequirementScope = (
  record: RequirementRecord,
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
  const enrollmentRows = await db.enrollment.findMany({
    select: {
      programId: true,
      sectionId: true,
      termId: true,
      yearLevel: true,
    },
    where: { status: "enrolled", studentId },
  });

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

  const requirementRows = await db.requirement.findMany({
    orderBy: { deadline: "asc" },
    select: requirementSelect,
    where: { deadline: { not: null }, isCurrent: true, status: "active" },
  });

  return Result.map(
    Result.all(
      requirementRows.map((row) =>
        decodeRowResult(requirementRecordSchema, row)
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
  const reportRows = await db.weeklyReport.findMany({
    orderBy: { weekEndDate: "asc" },
    select: {
      slug: true,
      status: true,
      weekEndDate: true,
      weekStartDate: true,
    },
    where: { placementId },
  });

  return Result.map(
    Result.all(
      reportRows.map((row) =>
        decodeRowResult(weeklyReportSummaryRowSchema, row)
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
