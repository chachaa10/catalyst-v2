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
import { decodeRow } from "@core/shared/persistence-row";
import { repositoryOnActiveDatabase } from "@core/shared/transaction";
import { Effect } from "effect";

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

const factsOf = (recordInput: PlacementRecord) => {
  const record = decodeRow(recordsPlacementRecordSchema, recordInput);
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
    officialCompletionDate: nullableDateKeyOf(record.officialCompletionDate),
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
};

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

const placementSummaryOf = (recordInput: SchedulePlacementRecord) => {
  const record = decodeRow(recordsSchedulePlacementSchema, recordInput);

  return {
    companyName: record.company.registeredName,
    officialCompletionDate: nullableDateKeyOf(record.officialCompletionDate),
    officialStartDate: nullableDateKeyOf(record.officialStartDate),
    slug: record.slug,
  };
};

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

const requirementDeadlinesFor = async (db: Database, studentId: bigint) => {
  const enrollmentRows = await db.enrollment.findMany({
    select: {
      programId: true,
      sectionId: true,
      termId: true,
      yearLevel: true,
    },
    where: { status: "enrolled", studentId },
  });

  const enrollments = enrollmentRows.map((row) =>
    decodeRow(enrollmentMatchRowSchema, row)
  );

  if (enrollments.length === 0) {
    return [];
  }

  const requirementRows = await db.requirement.findMany({
    orderBy: { deadline: "asc" },
    select: requirementSelect,
    where: { deadline: { not: null }, isCurrent: true, status: "active" },
  });

  const records = requirementRows.map((row) =>
    decodeRow(requirementRecordSchema, row)
  );

  return records.flatMap((record) => {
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
  }) satisfies RequirementDeadlineFact[];
};

const weeklyReportsFor = async (db: Database, placementId: bigint) => {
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

  const records = reportRows.map((row) =>
    decodeRow(weeklyReportSummaryRowSchema, row)
  );

  return records.map((record) => ({
    slug: record.slug,
    status: record.status,
    weekEndDate: dateKeyOf(record.weekEndDate),
    weekStartDate: dateKeyOf(record.weekStartDate),
  })) satisfies WeeklyReportFact[];
};

const buildPrismaRecordsPlacementRepository = (db: Database) =>
  ({
    readStudentPlacement: (input) =>
      Effect.tryPromise({
        catch: (cause) => asPlacementError(cause, "read_placement"),
        try: async () => {
          const studentId = toBigIntId(input.userId);

          if (studentId === null) {
            return null;
          }

          const record = await findCurrentPlacement(db, studentId);

          return record === null ? null : factsOf(record);
        },
      }),
    readStudentSchedule: (input) =>
      Effect.tryPromise({
        catch: (cause) => asPlacementError(cause, "read_schedule"),
        try: async () => {
          const studentId = toBigIntId(input.userId);

          if (studentId === null) {
            return {
              placement: null,
              requirementDeadlines: [],
              weeklyReports: [],
            };
          }

          const [placementRecord, requirementDeadlines] = await Promise.all([
            findSchedulePlacement(db, studentId),
            requirementDeadlinesFor(db, studentId),
          ]);

          const weeklyReports =
            placementRecord === null
              ? []
              : await weeklyReportsFor(db, placementRecord.id);

          return {
            placement:
              placementRecord === null
                ? null
                : placementSummaryOf(placementRecord),
            requirementDeadlines,
            weeklyReports,
          } satisfies StudentScheduleFacts;
        },
      }),
  }) satisfies Parameters<typeof RecordsPlacementRepository.of>[0];

export const createPrismaRecordsPlacementRepository = () =>
  repositoryOnActiveDatabase(buildPrismaRecordsPlacementRepository);
