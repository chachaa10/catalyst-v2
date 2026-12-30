import type { Database } from "@catalyst-v2/db";
import type { Prisma } from "@catalyst-v2/db/generated";
import {
  hoursGate,
  weekNumberFor,
} from "@core/modules/ojt-records/ojt-records.public";
import type {
  AdviserQueueRead,
  PlacementReadsRepository,
} from "@core/modules/placements/application/ports/placement-reads-repository";
import type {
  AdviserPlacementRow,
  NarrativeHistoryRow,
  NarrativeQueueRow,
  NarrativeStatusView,
  PlacementStatusView,
  SectionCourseContext,
  StudentPlacementView,
  WarStatusView,
  WarSubmissionHistoryRow,
  WarWeekView,
  FileRef,
} from "@core/modules/placements/domain/placement-views";
import { warWeekStatus } from "@core/modules/placements/domain/placement-views";
import { toBigIntId } from "@core/shared/keys";
import type { RowDecodeError } from "@core/shared/persistence-row";
import { decodeRowResult, liftRowResult } from "@core/shared/persistence-row";
import { repositoryOnActiveDatabase } from "@core/shared/transaction";
import { Effect, pipe, Result } from "effect";

import { asPlacementError } from "./persistence-errors";
import { adviserPlacementWhere } from "./placements-adviser-scope";
import {
  adviserPlacementRowSchema,
  journalAggregateRowSchema,
  narrativeRecordSchema,
  placementMinutesRowSchema,
  sectionAssignmentRowSchema,
  sectionContextRowSchema,
  studentEnrollmentContextRowSchema,
  studentPlacementRecordSchema,
  timeRecordAggregateRowSchema,
  weeklyRecordSchema,
} from "./placements-row-schemas";

type PlacementReadsRepositoryContract = PlacementReadsRepository["Service"];

type Client = Pick<
  Database,
  | "adviserAssignment"
  | "dailyJournal"
  | "documentSubmission"
  | "enrollment"
  | "placement"
  | "timeRecord"
  | "weeklyReport"
>;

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

const placementStatusToDomain: (status: string) => PlacementStatusView = (
  status
) => {
  if (status === "completed") {
    return "completed";
  }

  if (status === "cancelled" || status === "terminated") {
    return "ended";
  }

  return "active";
};

const narrativeStatusToDomain: (
  status: string | null | undefined
) => NarrativeStatusView = (status) => {
  if (status === "submitted" || status === "under_review") {
    return "in_review";
  }

  if (status === "approved") {
    return "accepted";
  }

  if (status === "needs_revision" || status === "rejected") {
    return "returned";
  }

  return "none";
};

const warStatusToDomain: (status: string) => WarStatusView = (status) => {
  if (status === "submitted") {
    return "in_review";
  }

  if (status === "approved") {
    return "recorded";
  }

  if (status === "needs_revision" || status === "rejected") {
    return "returned";
  }

  return "draft";
};

const warSubmissionStatusToDomain: (
  status: string
) => "in_review" | "recorded" | "returned" = (status) => {
  if (status === "approved") {
    return "recorded" as const;
  }

  if (status === "needs_revision" || status === "rejected") {
    return "returned" as const;
  }

  return "in_review" as const;
};

interface FileRecord {
  originalFilename: string;
  sizeBytes: bigint;
  slug: string;
}

const fileOf = (record: FileRecord | null | undefined) => {
  if (!record) {
    return null;
  }

  return {
    documentId: record.slug,
    fileName: record.originalFilename,
    sizeBytes: Number(record.sizeBytes),
  };
};

const emptyFile: FileRef = { documentId: "", fileName: "", sizeBytes: 0 };

const fileSelect = {
  originalFilename: true,
  sizeBytes: true,
  slug: true,
} as const;

const approvedSum = (rows: { renderedMinutes: number | null }[]) =>
  rows.reduce((total, row) => total + (row.renderedMinutes ?? 0), 0);

const ongoingStatuses = [
  "pending_requirements",
  "pending_deployment",
  "active",
  "inactive",
  "pending_completion_review",
] as const;

const narrativeWhere = {
  requirement: { slug: { startsWith: "narrative-report" } },
} as const;

interface WeekAggregate {
  approvedMinutes: number;
  draftDayCount: number;
  draftMinutes: number;
}

interface PlacementAggregate {
  journals: Date[];
  records: { approved: boolean; minutes: number; workDate: Date }[];
}

const inWeek = (date: Date, start: Date, end: Date) =>
  date.getTime() >= start.getTime() && date.getTime() <= end.getTime();

const aggregatesFor: (
  client: Client,
  placementIds: bigint[]
) => Promise<
  Result.Result<Map<bigint, PlacementAggregate>, RowDecodeError>
> = async (client: Client, placementIds: bigint[]) => {
  if (placementIds.length === 0) {
    return Result.succeed(new Map<bigint, PlacementAggregate>());
  }

  const timeRows = await client.timeRecord.findMany({
    select: {
      placementId: true,
      renderedMinutes: true,
      status: true,
      workDate: true,
    },
    where: { placementId: { in: placementIds } },
  });

  const recordsResult = Result.all(
    timeRows.map((row) => decodeRowResult(timeRecordAggregateRowSchema, row))
  );

  if (Result.isFailure(recordsResult)) {
    return Result.fail(recordsResult.failure);
  }

  const journalRows = await client.dailyJournal.findMany({
    select: { journalDate: true, placementId: true },
    where: { placementId: { in: placementIds } },
  });

  const journalsResult = Result.all(
    journalRows.map((row) => decodeRowResult(journalAggregateRowSchema, row))
  );

  if (Result.isFailure(journalsResult)) {
    return Result.fail(journalsResult.failure);
  }

  const grouped = new Map<bigint, PlacementAggregate>();

  for (const row of recordsResult.success) {
    const entry = grouped.get(row.placementId) ?? { journals: [], records: [] };

    entry.records.push({
      approved: row.status === "approved",
      minutes: row.renderedMinutes ?? 0,
      workDate: row.workDate,
    });
    grouped.set(row.placementId, entry);
  }

  for (const row of journalsResult.success) {
    const entry = grouped.get(row.placementId) ?? { journals: [], records: [] };

    entry.journals.push(row.journalDate);
    grouped.set(row.placementId, entry);
  }

  return Result.succeed(grouped);
};

const weekAggregateOf = (
  grouped: PlacementAggregate | undefined,
  start: Date,
  end: Date
) => {
  if (grouped === undefined) {
    return { approvedMinutes: 0, draftDayCount: 0, draftMinutes: 0 };
  }

  return {
    approvedMinutes: grouped.records
      .filter((row) => row.approved && inWeek(row.workDate, start, end))
      .reduce((total, row) => total + row.minutes, 0),
    draftDayCount: grouped.journals.filter((date) => inWeek(date, start, end))
      .length,
    draftMinutes: grouped.records
      .filter((row) => inWeek(row.workDate, start, end))
      .reduce((total, row) => total + row.minutes, 0),
  };
};

const weeklySelect = {
  createdAt: true,
  placement: {
    select: {
      confirmedAt: true,
      company: { select: { registeredName: true } },
      id: true,
      slug: true,
      student: { select: { name: true } },
    },
  },
  reviewFeedback: true,
  reviewedAt: true,
  slug: true,
  status: true,
  submittedAt: true,
  supportingFile: {
    select: { ...fileSelect, checksumSha256: true },
  },
  updatedAt: true,
  weekEndDate: true,
  weekStartDate: true,
} as const;

type WeeklyRecord = Prisma.WeeklyReportGetPayload<{
  select: typeof weeklySelect;
}>;

const toWarWeek: (
  recordInput: WeeklyRecord,
  aggregate: WeekAggregate
) => Result.Result<WarWeekView, RowDecodeError> = (
  recordInput: WeeklyRecord,
  aggregate: WeekAggregate
) =>
  Result.map(decodeRowResult(weeklyRecordSchema, recordInput), (record) => {
    const status = warStatusToDomain(record.status);

    const draft =
      status === "draft"
        ? {
            dayCount: aggregate.draftDayCount,
            updatedAt: record.updatedAt.toISOString(),
            weeklyMinutes: aggregate.draftMinutes,
          }
        : null;

    const returned = status === "returned";

    return {
      canEditDraft: status === "draft" || returned,
      decidedAt: record.reviewedAt?.toISOString() ?? null,
      draft,
      draftDays: null,
      id: record.slug,
      placementId: record.placement.slug,
      returnReason: returned ? record.reviewFeedback : null,
      revision: record.submittedAt === null ? 0 : 1,
      signedFile: fileOf(record.supportingFile),
      status: warWeekStatus({
        draftExists: status === "draft",
        latestStatus:
          status === "in_review" ||
          status === "recorded" ||
          status === "returned"
            ? status
            : null,
      }),
      studentName: record.placement.student.name,
      submittedAt: record.submittedAt?.toISOString() ?? null,
      totalMinutes: aggregate.approvedMinutes,
      weekEnd: record.weekEndDate.toISOString(),
      weekNumber: weekNumberFor(
        record.placement.confirmedAt,
        record.weekStartDate
      ),
      weekStart: record.weekStartDate.toISOString(),
    } satisfies WarWeekView;
  });

const toWarWeeks: (
  client: Client,
  recordsInput: WeeklyRecord[]
) => Promise<Result.Result<WarWeekView[], RowDecodeError>> = async (
  client: Client,
  recordsInput: WeeklyRecord[]
) => {
  const recordsResult = Result.all(
    recordsInput.map((row) => decodeRowResult(weeklyRecordSchema, row))
  );

  if (Result.isFailure(recordsResult)) {
    return Result.fail(recordsResult.failure);
  }

  const records = recordsResult.success;
  const placementIds = [...new Set(records.map((row) => row.placement.id))];
  const groupedResult = await aggregatesFor(client, placementIds);

  return pipe(
    groupedResult,
    Result.flatMap((grouped) =>
      Result.all(
        records.map((record) =>
          toWarWeek(
            record,
            weekAggregateOf(
              grouped.get(record.placement.id),
              record.weekStartDate,
              record.weekEndDate
            )
          )
        )
      )
    )
  );
};

const narrativeSelect = {
  placement: {
    select: {
      carryOverMinutes: true,
      company: { select: { registeredName: true } },
      id: true,
      requiredHoursSnapshot: true,
      slug: true,
      student: { select: { name: true } },
    },
  },
  reviewFeedback: true,
  reviewedAt: true,
  slug: true,
  status: true,
  submittedAt: true,
  createdAt: true,
  documentSubmissionVersions: {
    orderBy: { versionNo: "desc" as const },
    select: { file: { select: fileSelect }, versionNo: true },
    take: 1,
  },
} as const;

type NarrativeRecord = Prisma.DocumentSubmissionGetPayload<{
  select: typeof narrativeSelect;
}>;

const toNarrative: (
  recordInput: NarrativeRecord,
  recordedMinutes: number
) => Result.Result<NarrativeHistoryRow, RowDecodeError> = (
  recordInput: NarrativeRecord,
  recordedMinutes: number
) =>
  Result.map(decodeRowResult(narrativeRecordSchema, recordInput), (record) => {
    const [latest] = record.documentSubmissionVersions;

    return {
      decidedAt: record.reviewedAt?.toISOString() ?? null,
      id: record.slug,
      recordedMinutes,
      returnReason: record.reviewFeedback,
      revision: latest?.versionNo ?? 0,
      signedFile: fileOf(latest?.file) ?? emptyFile,
      status: narrativeStatusToDomain(record.status),
      submittedAt: (record.submittedAt ?? record.createdAt).toISOString(),
      targetMinutes: record.placement.requiredHoursSnapshot * 60,
    } satisfies NarrativeHistoryRow;
  });

const approvedMinutesForPlacement: (
  client: Client,
  placementId: bigint,
  carryOverMinutes: number
) => Promise<Result.Result<number, RowDecodeError>> = async (
  client: Client,
  placementId: bigint,
  carryOverMinutes: number
) => {
  const timeRows = await client.timeRecord.findMany({
    select: { renderedMinutes: true },
    where: { placementId, status: "approved" },
  });

  const rowsResult = Result.all(
    timeRows.map((row) => decodeRowResult(placementMinutesRowSchema, row))
  );

  if (Result.isFailure(rowsResult)) {
    return Result.fail(rowsResult.failure);
  }

  return Result.succeed(carryOverMinutes + approvedSum(rowsResult.success));
};

const listAdviserPlacementsFor: (
  db: Database,
  adviserId: string
) => Promise<Result.Result<AdviserPlacementRow[], RowDecodeError>> = async (
  db: Database,
  adviserId: string
) => {
  const parsed = toBigIntId(adviserId);

  if (parsed === null) {
    return Result.succeed([]);
  }

  const placementWhereResult = await adviserPlacementWhere(db, parsed);

  if (Result.isFailure(placementWhereResult)) {
    return Result.fail(placementWhereResult.failure);
  }

  const rows = await db.placement.findMany({
    orderBy: [{ status: "asc" }, { confirmedAt: "desc" }],
    select: {
      _count: { select: { weeklyReports: { where: { status: "submitted" } } } },
      carryOverMinutes: true,
      company: { select: { registeredName: true } },
      confirmedAt: true,
      documentSubmissions: {
        orderBy: { createdAt: "desc" },
        select: { status: true },
        take: 1,
        where: narrativeWhere,
      },
      officialStartDate: true,
      program: { select: { abbreviation: true } },
      requiredHoursSnapshot: true,
      section: { select: { generatedName: true } },
      slug: true,
      status: true,
      student: { select: { name: true } },
      timeRecords: {
        select: { renderedMinutes: true },
        where: { status: "approved" },
      },
    },
    where: placementWhereResult.success,
  });

  return Result.all(
    rows.map((rowInput) =>
      Result.map(
        decodeRowResult(adviserPlacementRowSchema, rowInput),
        (row) =>
          ({
            companyName: row.company.registeredName,
            hours: {
              recordedMinutes:
                row.carryOverMinutes + approvedSum(row.timeRecords),
              targetMinutes: row.requiredHoursSnapshot * 60,
            },
            id: row.slug,
            narrativeStatus: narrativeStatusToDomain(
              row.documentSubmissions[0]?.status
            ),
            programCode: row.program.abbreviation,
            sectionCourseCode: row.section?.generatedName ?? "",
            startedAt: (row.officialStartDate ?? row.confirmedAt).toISOString(),
            status: placementStatusToDomain(row.status),
            studentName: row.student.name,
            warInReview: row._count.weeklyReports,
          }) satisfies AdviserPlacementRow
      )
    )
  );
};

const sectionContextSelect = {
  section: {
    select: {
      _count: {
        select: { enrollments: { where: { status: "enrolled" as const } } },
      },
      generatedName: true,
      program: {
        select: {
          abbreviation: true,
          name: true,
          requiredHoursDefault: true,
        },
      },
      slug: true,
      term: { select: { slug: true } },
    },
  },
} as const;

const listAdviserSectionContextsFor: (
  db: Database,
  userId: string
) => Promise<Result.Result<SectionCourseContext[], RowDecodeError>> = async (
  db: Database,
  userId: string
) => {
  const parsed = toBigIntId(userId);

  if (parsed === null) {
    return Result.succeed([]);
  }

  const rows = await db.adviserAssignment.findMany({
    orderBy: { section: { generatedName: "asc" } },
    select: {
      adviser: { select: { name: true } },
      slug: true,
      ...sectionContextSelect,
    },
    where: {
      adviserId: parsed,
      revokedAt: null,
      sectionId: { not: null },
      status: "active",
    },
  });

  return Result.map(
    Result.all(
      rows.map((rowInput) => decodeRowResult(sectionContextRowSchema, rowInput))
    ),
    (decoded) =>
      decoded.flatMap((row) =>
        row.section === null
          ? []
          : [
              {
                adviserName: row.adviser.name,
                code: row.section.generatedName,
                id: row.slug,
                ojtTargetMinutes: row.section.program.requiredHoursDefault * 60,
                programCode: row.section.program.abbreviation,
                programName: row.section.program.name,
                studentCount: row.section._count.enrollments,
                termCode: row.section.term.slug,
              } satisfies SectionCourseContext,
            ]
      )
  );
};

interface SectionAssignment {
  adviser: { name: string };
  sectionId: bigint | null;
  slug: string;
}

const assignmentsForSections: (
  db: Database,
  sectionIds: bigint[]
) => Promise<Result.Result<SectionAssignment[], RowDecodeError>> = async (
  db: Database,
  sectionIds: bigint[]
) => {
  if (sectionIds.length === 0) {
    return Result.succeed([]);
  }

  const rows = await db.adviserAssignment.findMany({
    orderBy: { createdAt: "asc" },
    select: {
      adviser: { select: { name: true } },
      sectionId: true,
      slug: true,
    },
    where: { sectionId: { in: sectionIds }, status: "active" },
  });

  return Result.all(
    rows.map((row) => decodeRowResult(sectionAssignmentRowSchema, row))
  );
};

const firstAssignmentBySection = (assignments: SectionAssignment[]) => {
  const bySection = new Map<bigint, { name: string; slug: string }>();

  for (const assignment of assignments) {
    if (assignment.sectionId !== null && !bySection.has(assignment.sectionId)) {
      bySection.set(assignment.sectionId, {
        name: assignment.adviser.name,
        slug: assignment.slug,
      });
    }
  }

  return bySection;
};

const listStudentSectionContextsFor: (
  db: Database,
  userId: string
) => Promise<Result.Result<SectionCourseContext[], RowDecodeError>> = async (
  db: Database,
  userId: string
) => {
  const parsed = toBigIntId(userId);

  if (parsed === null) {
    return Result.succeed([]);
  }

  const enrollments = await db.enrollment.findMany({
    orderBy: { section: { generatedName: "asc" } },
    select: studentEnrollmentSelect,
    where: {
      sectionId: { not: null },
      status: "enrolled",
      studentId: parsed,
    },
  });

  const sectionIds = [
    ...new Set(
      enrollments.flatMap((row) =>
        row.sectionId === null ? [] : [row.sectionId]
      )
    ),
  ];

  const assignmentsResult = await assignmentsForSections(db, sectionIds);

  if (Result.isFailure(assignmentsResult)) {
    return Result.fail(assignmentsResult.failure);
  }

  const bySection = firstAssignmentBySection(assignmentsResult.success);

  return Result.map(
    Result.all(enrollments.map((row) => studentContextRow(row, bySection))),
    (groups) => groups.flat()
  );
};

const studentEnrollmentSelect = {
  sectionId: true,
  ...sectionContextSelect,
} as const;

type StudentEnrollmentRow = Prisma.EnrollmentGetPayload<{
  select: typeof studentEnrollmentSelect;
}>;

const studentContextRow: (
  rowInput: StudentEnrollmentRow,
  bySection: Map<bigint, { name: string; slug: string }>
) => Result.Result<SectionCourseContext[], RowDecodeError> = (
  rowInput: StudentEnrollmentRow,
  bySection: Map<bigint, { name: string; slug: string }>
) =>
  Result.map(
    decodeRowResult(studentEnrollmentContextRowSchema, rowInput),
    (row) =>
      row.section === null || row.sectionId === null
        ? []
        : [
            {
              adviserName: bySection.get(row.sectionId)?.name ?? null,
              code: row.section.generatedName,
              id: bySection.get(row.sectionId)?.slug ?? row.section.slug,
              ojtTargetMinutes: row.section.program.requiredHoursDefault * 60,
              programCode: row.section.program.abbreviation,
              programName: row.section.program.name,
              studentCount: row.section._count.enrollments,
              termCode: row.section.term.slug,
            } satisfies SectionCourseContext,
          ]
  );

const studentPlacementSelect = {
  adviser: { select: { name: true } },
  carryOverMinutes: true,
  company: { select: { registeredName: true } },
  confirmedAt: true,
  documentSubmissions: {
    orderBy: { createdAt: "desc" as const },
    select: { status: true },
    take: 1,
    where: narrativeWhere,
  },
  officialStartDate: true,
  program: { select: { abbreviation: true } },
  requiredHoursSnapshot: true,
  section: { select: { generatedName: true } },
  slug: true,
  source: true,
  status: true,
  supervisorName: true,
  timeRecords: {
    select: { renderedMinutes: true },
    where: { status: "approved" as const },
  },
} as const;

type StudentPlacementRecord = Prisma.PlacementGetPayload<{
  select: typeof studentPlacementSelect;
}>;

const toStudentPlacementView: (
  recordInput: StudentPlacementRecord
) => Result.Result<StudentPlacementView, RowDecodeError> = (
  recordInput: StudentPlacementRecord
) =>
  Result.map(
    decodeRowResult(studentPlacementRecordSchema, recordInput),
    (record) => {
      const hours = {
        recordedMinutes:
          record.carryOverMinutes + approvedSum(record.timeRecords),
        targetMinutes: record.requiredHoursSnapshot * 60,
      };

      const gate = hoursGate(hours);
      const domainStatus = placementStatusToDomain(record.status);

      return {
        adviserName: record.adviser?.name ?? "",
        companyName: record.company.registeredName,
        hours,
        id: record.slug,
        narrativeStatus: narrativeStatusToDomain(
          record.documentSubmissions[0]?.status
        ),
        ojtComplete: domainStatus === "completed",
        pefBlockedReason: gate.reason,
        pefOpen: gate.open,
        programCode: record.program.abbreviation,
        route:
          record.source === "external"
            ? ("outside" as const)
            : ("portal" as const),
        sectionCourseCode: record.section?.generatedName ?? "",
        startedAt: (
          record.officialStartDate ?? record.confirmedAt
        ).toISOString(),
        status: domainStatus,
        supervisorName: record.supervisorName,
      } satisfies StudentPlacementView;
    }
  );

const findStudentPlacement = async (db: Database, studentId: bigint) =>
  (await db.placement.findFirst({
    orderBy: { confirmedAt: "desc" },
    select: studentPlacementSelect,
    where: { status: { in: [...ongoingStatuses] }, studentId },
  })) ??
  (await db.placement.findFirst({
    orderBy: { confirmedAt: "desc" },
    select: studentPlacementSelect,
    where: { status: "completed", studentId },
  }));

const readStudentPlacementFor: (
  db: Database,
  userId: string
) => Promise<
  Result.Result<StudentPlacementView | null, RowDecodeError>
> = async (db: Database, userId: string) => {
  const parsed = toBigIntId(userId);

  if (parsed === null) {
    return Result.succeed(null);
  }

  const record = await findStudentPlacement(db, parsed);

  return record === null
    ? Result.succeed(null)
    : toStudentPlacementView(record);
};

const placeWhereFor = async (db: Database, adviserId: string | null) => {
  if (adviserId === null || adviserId === "") {
    return Result.succeed({});
  }

  const parsed = toBigIntId(adviserId);

  return parsed === null
    ? Result.succeed({ id: -1n })
    : await adviserPlacementWhere(db, parsed);
};

const listWarWeeksFor: (
  db: Database,
  input: { adviserId: string | null; placementId: string }
) => Promise<Result.Result<WarWeekView[], RowDecodeError>> = async (
  db: Database,
  input: { adviserId: string | null; placementId: string }
) => {
  const placeWhereResult = await placeWhereFor(db, input.adviserId);

  if (Result.isFailure(placeWhereResult)) {
    return Result.fail(placeWhereResult.failure);
  }

  const records = await db.weeklyReport.findMany({
    orderBy: { weekStartDate: "asc" },
    select: weeklySelect,
    where: {
      placement: { ...placeWhereResult.success, slug: input.placementId },
    },
  });

  return await toWarWeeks(db, records);
};

const readWarWeekFor: (
  db: Database,
  input: { adviserId: string | null; reportId: string }
) => Promise<Result.Result<WarWeekView | null, RowDecodeError>> = async (
  db: Database,
  input: { adviserId: string | null; reportId: string }
) => {
  const placeWhereResult = await placeWhereFor(db, input.adviserId);

  if (Result.isFailure(placeWhereResult)) {
    return Result.fail(placeWhereResult.failure);
  }

  const record = await db.weeklyReport.findFirst({
    select: weeklySelect,
    where: { placement: placeWhereResult.success, slug: input.reportId },
  });

  if (record === null) {
    return Result.succeed(null);
  }

  const weeksResult = await toWarWeeks(db, [record]);

  return weeksResult.pipe(Result.map((weeks) => weeks[0] ?? null));
};

type WarSubmissionRecord = Prisma.WeeklyReportGetPayload<{
  select: typeof weeklySelect;
}>;

const toWarSubmissionRow = (
  record: WarSubmissionRecord,
  aggregate: WeekAggregate
) => {
  const status = warSubmissionStatusToDomain(record.status);
  const returned = status === "returned";

  return {
    contentSha256: record.supportingFile?.checksumSha256 ?? "",
    decidedAt: record.reviewedAt?.toISOString() ?? null,
    id: record.slug,
    recordedMinutes: status === "recorded" ? aggregate.approvedMinutes : null,
    returnReason: returned ? record.reviewFeedback : null,
    revision: 1,
    signedFile: fileOf(record.supportingFile),
    status,
    submittedAt: (record.submittedAt ?? record.createdAt).toISOString(),
  } satisfies WarSubmissionHistoryRow;
};

const listWarSubmissionsFor: (
  db: Database,
  input: { adviserId: string | null; reportId: string }
) => Promise<Result.Result<WarSubmissionHistoryRow[], RowDecodeError>> = async (
  db: Database,
  input: { adviserId: string | null; reportId: string }
) => {
  const placeWhereResult = await placeWhereFor(db, input.adviserId);

  if (Result.isFailure(placeWhereResult)) {
    return Result.fail(placeWhereResult.failure);
  }

  const recordRow = await db.weeklyReport.findFirst({
    select: weeklySelect,
    where: { placement: placeWhereResult.success, slug: input.reportId },
  });

  if (recordRow === null) {
    return Result.succeed([]);
  }

  const recordResult = decodeRowResult(weeklyRecordSchema, recordRow);

  if (Result.isFailure(recordResult)) {
    return Result.fail(recordResult.failure);
  }

  const record = recordResult.success;

  if (record.status === "draft") {
    return Result.succeed([]);
  }

  const groupedResult = await aggregatesFor(db, [record.placement.id]);

  return groupedResult.pipe(
    Result.flatMap((grouped) => {
      const aggregate = weekAggregateOf(
        grouped.get(record.placement.id),
        record.weekStartDate,
        record.weekEndDate
      );

      return Result.succeed([toWarSubmissionRow(record, aggregate)]);
    })
  );
};

const listNarrativeHistoryFor: (
  db: Database,
  input: { adviserId: string | null; placementId: string }
) => Promise<Result.Result<NarrativeHistoryRow[], RowDecodeError>> = async (
  db: Database,
  input: { adviserId: string | null; placementId: string }
) => {
  const placeWhereResult = await placeWhereFor(db, input.adviserId);

  if (Result.isFailure(placeWhereResult)) {
    return Result.fail(placeWhereResult.failure);
  }

  const recordRows = await db.documentSubmission.findMany({
    orderBy: { createdAt: "asc" },
    select: narrativeSelect,
    where: {
      ...narrativeWhere,
      placement: { ...placeWhereResult.success, slug: input.placementId },
    },
  });

  const recordsResult = Result.all(
    recordRows.map((row) => decodeRowResult(narrativeRecordSchema, row))
  );

  if (Result.isFailure(recordsResult)) {
    return Result.fail(recordsResult.failure);
  }

  const records = recordsResult.success;

  if (records.length === 0) {
    return Result.succeed([]);
  }

  const [first] = records;

  const minutesResult =
    first === undefined
      ? Result.succeed(0)
      : await approvedMinutesForPlacement(
          db,
          first.placement.id,
          first.placement.carryOverMinutes
        );

  if (Result.isFailure(minutesResult)) {
    return Result.fail(minutesResult.failure);
  }

  const recordedMinutes = minutesResult.success;

  return Result.all(
    records.map((record) => toNarrative(record, recordedMinutes))
  );
};

const listAdviserQueueFor: (
  db: Database,
  adviserId: string
) => Promise<Result.Result<AdviserQueueRead, RowDecodeError>> = async (
  db: Database,
  adviserId: string
) => {
  const parsed = toBigIntId(adviserId);

  if (parsed === null) {
    return Result.succeed({ narratives: [], war: [] });
  }

  const placementWhereResult = await adviserPlacementWhere(db, parsed);

  if (Result.isFailure(placementWhereResult)) {
    return Result.fail(placementWhereResult.failure);
  }

  const reports = await db.weeklyReport.findMany({
    orderBy: { weekStartDate: "asc" },
    select: weeklySelect,
    where: {
      placement: placementWhereResult.success,
      status: "submitted",
    },
  });

  const narrativeRows = await db.documentSubmission.findMany({
    orderBy: { submittedAt: "asc" },
    select: narrativeSelect,
    where: {
      ...narrativeWhere,
      placement: placementWhereResult.success,
      status: { in: ["submitted", "under_review"] },
    },
  });

  const narrativesResult = Result.all(
    narrativeRows.map((row) => decodeRowResult(narrativeRecordSchema, row))
  );

  if (Result.isFailure(narrativesResult)) {
    return Result.fail(narrativesResult.failure);
  }

  const narrativeRecords = narrativesResult.success;
  const warResult = await toWarWeeks(db, reports);

  if (Result.isFailure(warResult)) {
    return Result.fail(warResult.failure);
  }

  const placementIds = [
    ...new Set(narrativeRecords.map((row) => row.placement.id)),
  ];

  const recordedEntries = await Promise.all(
    placementIds.map(async (placementId) => {
      const record = narrativeRecords.find(
        (row) => row.placement.id === placementId
      );

      if (record === undefined) {
        return Result.succeed([placementId, 0] as const);
      }

      const minutesResult = await approvedMinutesForPlacement(
        db,
        placementId,
        record.placement.carryOverMinutes
      );

      return minutesResult.pipe(
        Result.map((minutes) => [placementId, minutes] as const)
      );
    })
  );

  return Result.flatMap(Result.all(recordedEntries), (entries) => {
    const recordedByPlacement = new Map(entries);

    return Result.map(
      Result.all(
        narrativeRecords.map((record) =>
          Result.map(
            toNarrative(
              record,
              recordedByPlacement.get(record.placement.id) ?? 0
            ),
            (narrative) =>
              ({
                ...narrative,
                companyName: record.placement.company.registeredName,
                placementId: record.placement.slug,
                studentName: record.placement.student.name,
              }) satisfies NarrativeQueueRow
          )
        )
      ),
      (narratives) => ({ narratives, war: warResult.success })
    );
  });
};

const buildPrismaPlacementReadsRepository = (db: Database) =>
  ({
    listAdviserPlacements: (input) =>
      dbResultCall(
        "read_adviser_placements",
        async () => await listAdviserPlacementsFor(db, input.adviserId)
      ),

    listAdviserSectionContexts: (input) =>
      dbResultCall(
        "read_section_courses",
        async () => await listAdviserSectionContextsFor(db, input.userId)
      ),

    listAdviserQueue: (input) =>
      dbResultCall(
        "read_adviser_queue",
        async () => await listAdviserQueueFor(db, input.adviserId)
      ),

    listNarrativeHistory: (input) =>
      dbResultCall(
        "read_report_history",
        async () => await listNarrativeHistoryFor(db, input)
      ),

    listStudentSectionContexts: (input) =>
      dbResultCall(
        "read_section_courses",
        async () => await listStudentSectionContextsFor(db, input.userId)
      ),

    listWarSubmissions: (input) =>
      dbResultCall(
        "read_signed_revisions",
        async () => await listWarSubmissionsFor(db, input)
      ),

    listWarWeeks: (input) =>
      dbResultCall(
        "read_signed_weeks",
        async () => await listWarWeeksFor(db, input)
      ),

    readStudentPlacement: (input) =>
      dbResultCall(
        "read_placement",
        async () => await readStudentPlacementFor(db, input.userId)
      ),

    readWarWeek: (input) =>
      dbResultCall(
        "read_weekly_report",
        async () => await readWarWeekFor(db, input)
      ),
  }) satisfies PlacementReadsRepositoryContract;

export const createPrismaPlacementReadsRepository = () =>
  repositoryOnActiveDatabase(buildPrismaPlacementReadsRepository);
