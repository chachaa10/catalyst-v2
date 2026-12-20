import type { Database } from "@catalyst-v2/db";
import type { Prisma } from "@catalyst-v2/db/generated";
import {
  hoursGate,
  weekNumberFor,
} from "@core/modules/ojt-records/ojt-records.public";
import type { PlacementReadsRepository } from "@core/modules/placements/application/ports/placement-reads-repository";
import type {
  NarrativeStatusView,
  PlacementStatusView,
  WarStatusView,
  FileRef,
} from "@core/modules/placements/domain/placement-views";
import { warWeekStatus } from "@core/modules/placements/domain/placement-views";
import { toBigIntId } from "@core/shared/keys";
import { decodeRow } from "@core/shared/persistence-row";
import { repositoryOnActiveDatabase } from "@core/shared/transaction";
import { Effect } from "effect";

import { asPlacementError } from "./persistence-errors";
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

const aggregatesFor = async (client: Client, placementIds: bigint[]) => {
  if (placementIds.length === 0) {
    return new Map<bigint, PlacementAggregate>();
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

  const records = timeRows.map((row) =>
    decodeRow(timeRecordAggregateRowSchema, row)
  );

  const journalRows = await client.dailyJournal.findMany({
    select: { journalDate: true, placementId: true },
    where: { placementId: { in: placementIds } },
  });

  const journals = journalRows.map((row) =>
    decodeRow(journalAggregateRowSchema, row)
  );

  const grouped = new Map<bigint, PlacementAggregate>();

  for (const row of records) {
    const entry = grouped.get(row.placementId) ?? { journals: [], records: [] };

    entry.records.push({
      approved: row.status === "approved",
      minutes: row.renderedMinutes ?? 0,
      workDate: row.workDate,
    });
    grouped.set(row.placementId, entry);
  }

  for (const row of journals) {
    const entry = grouped.get(row.placementId) ?? { journals: [], records: [] };

    entry.journals.push(row.journalDate);
    grouped.set(row.placementId, entry);
  }

  return grouped;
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

const toWarWeek = (recordInput: WeeklyRecord, aggregate: WeekAggregate) => {
  const record = decodeRow(weeklyRecordSchema, recordInput);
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
        status === "in_review" || status === "recorded" || status === "returned"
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
  };
};

const toWarWeeks = async (client: Client, recordsInput: WeeklyRecord[]) => {
  const records = recordsInput.map((row) => decodeRow(weeklyRecordSchema, row));
  const placementIds = [...new Set(records.map((row) => row.placement.id))];
  const grouped = await aggregatesFor(client, placementIds);

  return records.map((record) =>
    toWarWeek(
      record,
      weekAggregateOf(
        grouped.get(record.placement.id),
        record.weekStartDate,
        record.weekEndDate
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

const toNarrative = (recordInput: NarrativeRecord, recordedMinutes: number) => {
  const record = decodeRow(narrativeRecordSchema, recordInput);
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
  };
};

const approvedMinutesForPlacement = async (
  client: Client,
  placementId: bigint,
  carryOverMinutes: number
) => {
  const timeRows = await client.timeRecord.findMany({
    select: { renderedMinutes: true },
    where: { placementId, status: "approved" },
  });

  const rows = timeRows.map((row) => decodeRow(placementMinutesRowSchema, row));

  return carryOverMinutes + approvedSum(rows);
};

const adviserWhere = (adviserId: string | null) => {
  if (adviserId === null || adviserId === "") {
    return {};
  }

  const parsed = toBigIntId(adviserId);

  return parsed === null ? { id: -1n } : { adviserId: parsed };
};

const listAdviserPlacementsFor = async (db: Database, adviserId: string) => {
  const parsed = toBigIntId(adviserId);

  if (parsed === null) {
    return [];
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
    where: { adviserId: parsed },
  });

  return rows.map((rowInput) => {
    const row = decodeRow(adviserPlacementRowSchema, rowInput);

    return {
      companyName: row.company.registeredName,
      hours: {
        recordedMinutes: row.carryOverMinutes + approvedSum(row.timeRecords),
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
    };
  });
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

const listAdviserSectionContextsFor = async (db: Database, userId: string) => {
  const parsed = toBigIntId(userId);

  if (parsed === null) {
    return [];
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
      sectionId: { not: null },
      status: "active",
    },
  });

  return rows.flatMap((rowInput) => {
    const row = decodeRow(sectionContextRowSchema, rowInput);

    return row.section === null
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
          },
        ];
  });
};

const assignmentsForSections = async (db: Database, sectionIds: bigint[]) => {
  if (sectionIds.length === 0) {
    return [];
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

  return rows.map((row) => decodeRow(sectionAssignmentRowSchema, row));
};

type SectionAssignment = Awaited<
  ReturnType<typeof assignmentsForSections>
>[number];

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

const listStudentSectionContextsFor = async (db: Database, userId: string) => {
  const parsed = toBigIntId(userId);

  if (parsed === null) {
    return [];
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

  const assignments = await assignmentsForSections(db, sectionIds);
  const bySection = firstAssignmentBySection(assignments);

  return enrollments.flatMap((row) => studentContextRow(row, bySection));
};

const studentEnrollmentSelect = {
  sectionId: true,
  ...sectionContextSelect,
} as const;

type StudentEnrollmentRow = Prisma.EnrollmentGetPayload<{
  select: typeof studentEnrollmentSelect;
}>;

const studentContextRow = (
  rowInput: StudentEnrollmentRow,
  bySection: Map<bigint, { name: string; slug: string }>
) => {
  const row = decodeRow(studentEnrollmentContextRowSchema, rowInput);

  if (row.section === null || row.sectionId === null) {
    return [];
  }

  const assignment = bySection.get(row.sectionId);

  return [
    {
      adviserName: assignment?.name ?? null,
      code: row.section.generatedName,
      id: assignment?.slug ?? row.section.slug,
      ojtTargetMinutes: row.section.program.requiredHoursDefault * 60,
      programCode: row.section.program.abbreviation,
      programName: row.section.program.name,
      studentCount: row.section._count.enrollments,
      termCode: row.section.term.slug,
    },
  ];
};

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

const toStudentPlacementView = (recordInput: StudentPlacementRecord) => {
  const record = decodeRow(studentPlacementRecordSchema, recordInput);

  const hours = {
    recordedMinutes: record.carryOverMinutes + approvedSum(record.timeRecords),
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
      record.source === "external" ? ("outside" as const) : ("portal" as const),
    sectionCourseCode: record.section?.generatedName ?? "",
    startedAt: (record.officialStartDate ?? record.confirmedAt).toISOString(),
    status: domainStatus,
    supervisorName: record.supervisorName,
  };
};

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

const readStudentPlacementFor = async (db: Database, userId: string) => {
  const parsed = toBigIntId(userId);

  if (parsed === null) {
    return null;
  }

  const record = await findStudentPlacement(db, parsed);

  return record === null ? null : toStudentPlacementView(record);
};

const placeWhereFor = (adviserId: string | null) => {
  const scope = adviserWhere(adviserId);

  return "adviserId" in scope ? scope : {};
};

const listWarWeeksFor = async (
  db: Database,
  input: { adviserId: string | null; placementId: string }
) => {
  const placeWhere = placeWhereFor(input.adviserId);

  const records = await db.weeklyReport.findMany({
    orderBy: { weekStartDate: "asc" },
    select: weeklySelect,
    where: {
      placement: { ...placeWhere, slug: input.placementId },
    },
  });

  return await toWarWeeks(db, records);
};

const readWarWeekFor = async (
  db: Database,
  input: { adviserId: string | null; reportId: string }
) => {
  const placeWhere = placeWhereFor(input.adviserId);

  const record = await db.weeklyReport.findFirst({
    select: weeklySelect,
    where: { placement: placeWhere, slug: input.reportId },
  });

  if (record === null) {
    return null;
  }

  const [week] = await toWarWeeks(db, [record]);

  return week ?? null;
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
  };
};

const listWarSubmissionsFor = async (
  db: Database,
  input: { adviserId: string | null; reportId: string }
) => {
  const placeWhere = placeWhereFor(input.adviserId);

  const recordRow = await db.weeklyReport.findFirst({
    select: weeklySelect,
    where: { placement: placeWhere, slug: input.reportId },
  });

  if (recordRow === null) {
    return [];
  }

  const record = decodeRow(weeklyRecordSchema, recordRow);

  if (record.status === "draft") {
    return [];
  }

  const grouped = await aggregatesFor(db, [record.placement.id]);

  const aggregate = weekAggregateOf(
    grouped.get(record.placement.id),
    record.weekStartDate,
    record.weekEndDate
  );

  return [toWarSubmissionRow(record, aggregate)];
};

const listNarrativeHistoryFor = async (
  db: Database,
  input: { adviserId: string | null; placementId: string }
) => {
  const placeWhere = placeWhereFor(input.adviserId);

  const recordRows = await db.documentSubmission.findMany({
    orderBy: { createdAt: "asc" },
    select: narrativeSelect,
    where: {
      ...narrativeWhere,
      placement: { ...placeWhere, slug: input.placementId },
    },
  });

  const records = recordRows.map((row) =>
    decodeRow(narrativeRecordSchema, row)
  );

  if (records.length === 0) {
    return [];
  }

  const [first] = records;

  const recordedMinutes =
    first === undefined
      ? 0
      : await approvedMinutesForPlacement(
          db,
          first.placement.id,
          first.placement.carryOverMinutes
        );

  return records.map((record) => toNarrative(record, recordedMinutes));
};

const listAdviserQueueFor = async (db: Database, adviserId: string) => {
  const parsed = toBigIntId(adviserId);

  if (parsed === null) {
    return { narratives: [], war: [] };
  }

  const reports = await db.weeklyReport.findMany({
    orderBy: { weekStartDate: "asc" },
    select: weeklySelect,
    where: {
      placement: { adviserId: parsed },
      status: "submitted",
    },
  });

  const narrativeRows = await db.documentSubmission.findMany({
    orderBy: { submittedAt: "asc" },
    select: narrativeSelect,
    where: {
      ...narrativeWhere,
      placement: { adviserId: parsed },
      status: { in: ["submitted", "under_review"] },
    },
  });

  const narrativeRecords = narrativeRows.map((row) =>
    decodeRow(narrativeRecordSchema, row)
  );

  const war = await toWarWeeks(db, reports);

  const placementIds = [
    ...new Set(narrativeRecords.map((row) => row.placement.id)),
  ];

  const recordedEntries = await Promise.all(
    placementIds.map(async (placementId) => {
      const record = narrativeRecords.find(
        (row) => row.placement.id === placementId
      );

      const minutes =
        record === undefined
          ? 0
          : await approvedMinutesForPlacement(
              db,
              placementId,
              record.placement.carryOverMinutes
            );

      return [placementId, minutes] as const;
    })
  );

  const recordedByPlacement = new Map(recordedEntries);

  return {
    narratives: narrativeRecords.map((record) => ({
      ...toNarrative(record, recordedByPlacement.get(record.placement.id) ?? 0),
      companyName: record.placement.company.registeredName,
      placementId: record.placement.slug,
      studentName: record.placement.student.name,
    })),
    war,
  };
};

const buildPrismaPlacementReadsRepository = (db: Database) =>
  ({
    listAdviserPlacements: (input) =>
      Effect.tryPromise({
        catch: (cause) => asPlacementError(cause, "read_adviser_placements"),
        try: async () => await listAdviserPlacementsFor(db, input.adviserId),
      }),

    listAdviserSectionContexts: (input) =>
      Effect.tryPromise({
        catch: (cause) => asPlacementError(cause, "read_section_courses"),
        try: async () => await listAdviserSectionContextsFor(db, input.userId),
      }),

    listAdviserQueue: (input) =>
      Effect.tryPromise({
        catch: (cause) => asPlacementError(cause, "read_adviser_queue"),
        try: async () => await listAdviserQueueFor(db, input.adviserId),
      }),

    listNarrativeHistory: (input) =>
      Effect.tryPromise({
        catch: (cause) => asPlacementError(cause, "read_report_history"),
        try: async () => await listNarrativeHistoryFor(db, input),
      }),

    listStudentSectionContexts: (input) =>
      Effect.tryPromise({
        catch: (cause) => asPlacementError(cause, "read_section_courses"),
        try: async () => await listStudentSectionContextsFor(db, input.userId),
      }),

    listWarSubmissions: (input) =>
      Effect.tryPromise({
        catch: (cause) => asPlacementError(cause, "read_signed_revisions"),
        try: async () => await listWarSubmissionsFor(db, input),
      }),

    listWarWeeks: (input) =>
      Effect.tryPromise({
        catch: (cause) => asPlacementError(cause, "read_signed_weeks"),
        try: async () => await listWarWeeksFor(db, input),
      }),

    readStudentPlacement: (input) =>
      Effect.tryPromise({
        catch: (cause) => asPlacementError(cause, "read_placement"),
        try: async () => await readStudentPlacementFor(db, input.userId),
      }),

    readWarWeek: (input) =>
      Effect.tryPromise({
        catch: (cause) => asPlacementError(cause, "read_weekly_report"),
        try: async () => await readWarWeekFor(db, input),
      }),
  }) satisfies PlacementReadsRepositoryContract;

export const createPrismaPlacementReadsRepository = () =>
  repositoryOnActiveDatabase(buildPrismaPlacementReadsRepository);
