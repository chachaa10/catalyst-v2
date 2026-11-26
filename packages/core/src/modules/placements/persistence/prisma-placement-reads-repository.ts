import type { Database } from "@catalyst-v2/db";
import { Effect } from "effect";

import { AppError, databaseError } from "../../../shared/errors";
import type {
  AdviserQueueRead,
  PlacementReadsRepositoryShape,
} from "../application/ports/placement-reads-repository";
import { hoursGate } from "../domain/lcc-workflow";
import type {
  AdviserPlacementRow,
  FileRef,
  NarrativeHistoryRow,
  NarrativeQueueRow,
  NarrativeStatusView,
  PlacementHours,
  PlacementStatusView,
  SectionCourseContext,
  StudentPlacementView,
  WarDayView,
  WarDraftSummary,
  WarSubmissionHistoryRow,
  WarWeekView,
} from "../domain/placement-views";
import { narrativeStatusOf, warWeekStatus } from "../domain/placement-views";

type TransactionClient = Parameters<Parameters<Database["$transaction"]>[0]>[0];

const asAppError = (cause: unknown, fallback: string): AppError => {
  if (cause instanceof AppError) {
    return cause;
  }
  const detail = cause instanceof Error ? cause.message : "";
  return databaseError(detail.length > 0 ? `${fallback} ${detail}` : fallback);
};

const fileSelect = { fileName: true, id: true, sizeBytes: true } as const;

interface FileRecord {
  fileName: string;
  id: string;
  sizeBytes: number;
}

const fileOf = (record: FileRecord | null): FileRef | null =>
  record
    ? {
        documentId: record.id,
        fileName: record.fileName,
        sizeBytes: record.sizeBytes,
      }
    : null;

const warInclude = {
  draft: {
    select: {
      days: {
        orderBy: { workDate: "asc" },
        select: {
          accomplishments: true,
          netMinutes: true,
          timeRanges: { select: { endMinute: true, startMinute: true } },
          workDate: true,
        },
      },
      updatedAt: true,
    },
  },
  submissions: {
    orderBy: { revision: "desc" },
    select: {
      contentSha256: true,
      decidedAt: true,
      document: { select: fileSelect },
      id: true,
      recordedMinutes: true,
      returnReason: true,
      revision: true,
      status: true,
      submittedAt: true,
    },
  },
} as const;

interface WarReportRecord {
  draft: {
    days: {
      accomplishments: string;
      netMinutes: number;
      timeRanges: { endMinute: number; startMinute: number }[];
      workDate: Date;
    }[];
    updatedAt: Date;
  } | null;
  id: string;
  placement: {
    companyName: string;
    id: string;
    studentName: string;
  };
  submissions: {
    contentSha256: string;
    decidedAt: Date | null;
    document: FileRecord;
    id: string;
    recordedMinutes: number | null;
    returnReason: string | null;
    revision: number;
    status: string;
    submittedAt: Date;
  }[];
  weekEnd: Date;
  weekNumber: number;
  weekStart: Date;
}

const days = (record: WarReportRecord): WarDayView[] =>
  (record.draft?.days ?? []).map((day) => ({
    accomplishments: day.accomplishments,
    netMinutes: day.netMinutes,
    timeRanges: day.timeRanges,
    workDate: day.workDate.toISOString(),
  }));

const weeklyMinutes = (record: WarReportRecord): number =>
  (record.draft?.days ?? []).reduce((sum, day) => sum + day.netMinutes, 0);

const signedStatusOf = (
  value: string | undefined
): "in_review" | "recorded" | "returned" | null =>
  value === "in_review" || value === "recorded" || value === "returned"
    ? value
    : null;

const draftOf = (
  record: WarReportRecord
): { days: WarDayView[] | null; summary: WarDraftSummary | null } => {
  if (!record.draft) {
    return { days: null, summary: null };
  }
  return {
    days: days(record),
    summary: {
      dayCount: record.draft.days.length,
      updatedAt: record.draft.updatedAt.toISOString(),
      weeklyMinutes: weeklyMinutes(record),
    },
  };
};

const toWarWeek = (record: WarReportRecord): WarWeekView => {
  const [latest] = record.submissions;
  const status = warWeekStatus({
    draftExists: record.draft !== null,
    latestStatus: signedStatusOf(latest?.status),
  });
  const draft = draftOf(record);
  return {
    canEditDraft:
      status === "none" || status === "draft" || status === "returned",
    decidedAt: latest?.decidedAt?.toISOString() ?? null,
    draft: draft.summary,
    draftDays: draft.days,
    id: record.id,
    placementId: record.placement.id,
    returnReason: latest?.returnReason ?? null,
    revision: latest?.revision ?? 0,
    signedFile: latest ? fileOf(latest.document) : null,
    status,
    studentName: record.placement.studentName,
    submittedAt: latest?.submittedAt.toISOString() ?? null,
    totalMinutes: latest?.recordedMinutes ?? weeklyMinutes(record),
    weekEnd: record.weekEnd.toISOString(),
    weekNumber: record.weekNumber,
    weekStart: record.weekStart.toISOString(),
  };
};

const narrativeSelect = {
  decidedAt: true,
  document: { select: fileSelect },
  id: true,
  recordedMinutes: true,
  revision: true,
  returnReason: true,
  status: true,
  submittedAt: true,
  targetMinutes: true,
} as const;

interface NarrativeRecord {
  decidedAt: Date | null;
  document: FileRecord;
  id: string;
  recordedMinutes: number | null;
  returnReason: string | null;
  revision: number;
  status: string;
  submittedAt: Date;
  targetMinutes: number | null;
}

const toNarrative = (record: NarrativeRecord): NarrativeHistoryRow => ({
  decidedAt: record.decidedAt?.toISOString() ?? null,
  id: record.id,
  recordedMinutes: record.recordedMinutes,
  returnReason: record.returnReason,
  revision: record.revision,
  signedFile: fileOf(record.document) as FileRef,
  status: record.status as NarrativeStatusView,
  submittedAt: record.submittedAt.toISOString(),
  targetMinutes: record.targetMinutes,
});

const recordedMinutesOf = (
  wars: { submissions: { recordedMinutes: number | null }[] }[]
): number =>
  wars.reduce(
    (total, report) =>
      total +
      report.submissions.reduce(
        (inner, submission) => inner + (submission.recordedMinutes ?? 0),
        0
      ),
    0
  );

const adviserNameOf = async (
  client: Pick<Database, "user">,
  adviserId: string
): Promise<string> => {
  const row = await client.user.findUnique({
    select: { name: true },
    where: { id: adviserId },
  });
  return row?.name ?? "";
};

const sectionContextOf = async (
  client: TransactionClient,
  sectionCourseIds: readonly string[]
): Promise<SectionCourseContext[]> => {
  if (sectionCourseIds.length === 0) {
    return [];
  }
  const rows = await client.sectionCourse.findMany({
    orderBy: { section: { code: "asc" } },
    select: {
      _count: { select: { enrollments: { where: { status: "active" } } } },
      adviserId: true,
      id: true,
      section: {
        select: {
          code: true,
          program: {
            select: { code: true, name: true, ojtTargetMinutes: true },
          },
          term: { select: { code: true } },
        },
      },
    },
    where: { id: { in: [...sectionCourseIds] } },
  });
  const adviserIds = [...new Set(rows.map((row) => row.adviserId))];
  const accounts = await client.user.findMany({
    select: { id: true, name: true },
    where: { id: { in: adviserIds } },
  });
  const names = new Map(accounts.map((account) => [account.id, account.name]));
  return rows.map((row) => ({
    adviserName: names.get(row.adviserId) ?? null,
    code: row.section.code,
    id: row.id,
    ojtTargetMinutes: row.section.program.ojtTargetMinutes,
    programCode: row.section.program.code,
    programName: row.section.program.name,
    studentCount: row._count.enrollments,
    termCode: row.section.term.code,
  }));
};

export const createPrismaPlacementReadsRepository = (
  db: Database
): PlacementReadsRepositoryShape => ({
  listAdviserPlacements: (input) =>
    Effect.tryPromise({
      catch: (cause) =>
        asAppError(cause, "Could not read the adviser placements."),
      try: async () => {
        const rows = await db.placement.findMany({
          orderBy: [{ status: "asc" }, { endsAt: "desc" }],
          select: {
            companyName: true,
            id: true,
            program: { select: { code: true, ojtTargetMinutes: true } },
            sectionCourseCode: true,
            startsAt: true,
            status: true,
            studentName: true,
            narrativeSubmissions: {
              orderBy: { revision: "desc" },
              select: { status: true },
              take: 1,
            },
            wars: {
              select: {
                submissions: {
                  select: { recordedMinutes: true, status: true },
                },
              },
            },
          },
          where: { adviserId: input.adviserId },
        });
        return rows.map((row): AdviserPlacementRow => ({
          companyName: row.companyName,
          hours: {
            recordedMinutes: recordedMinutesOf(row.wars),
            targetMinutes: row.program.ojtTargetMinutes,
          },
          id: row.id,
          narrativeStatus: narrativeStatusOf(
            (row.narrativeSubmissions[0]?.status as
              | "in_review"
              | "returned"
              | "accepted"
              | undefined) ?? null
          ),
          programCode: row.program.code,
          sectionCourseCode: row.sectionCourseCode,
          startedAt: row.startsAt.toISOString(),
          status: row.status as PlacementStatusView,
          studentName: row.studentName,
          warInReview: row.wars.reduce(
            (total, report) =>
              total +
              report.submissions.filter(
                (submission) => submission.status === "in_review"
              ).length,
            0
          ),
        }));
      },
    }),

  listAdviserSectionContexts: (input) =>
    Effect.tryPromise({
      catch: (cause) =>
        asAppError(cause, "Could not read the section courses."),
      try: async () => {
        const assignments = await db.sectionCourse.findMany({
          select: { id: true },
          where: { adviserId: input.userId },
        });
        return sectionContextOf(
          db,
          assignments.map((row) => row.id)
        );
      },
    }),

  listAdviserQueue: (input) =>
    Effect.tryPromise({
      catch: (cause) => asAppError(cause, "Could not read the adviser queue."),
      try: async (): Promise<AdviserQueueRead> => {
        const reports = await db.weeklyAccomplishmentReport.findMany({
          orderBy: { weekStart: "asc" },
          select: {
            ...warInclude,
            id: true,
            placement: {
              select: { companyName: true, id: true, studentName: true },
            },
            weekEnd: true,
            weekNumber: true,
            weekStart: true,
          },
          where: {
            placement: { adviserId: input.adviserId },
            submissions: { some: { status: "in_review" } },
          },
        });
        const narratives = await db.narrativeSubmission.findMany({
          orderBy: { submittedAt: "asc" },
          select: {
            ...narrativeSelect,
            placement: {
              select: {
                adviserId: true,
                companyName: true,
                id: true,
                studentName: true,
              },
            },
          },
          where: {
            placement: { adviserId: input.adviserId },
            status: "in_review",
          },
        });
        return {
          narratives: narratives.map((row): NarrativeQueueRow => ({
            ...toNarrative(row),
            companyName: row.placement.companyName,
            placementId: row.placement.id,
            studentName: row.placement.studentName,
          })),
          war: reports.map(toWarWeek),
        };
      },
    }),

  listNarrativeHistory: (input) =>
    Effect.tryPromise({
      catch: (cause) => asAppError(cause, "Could not read the report history."),
      try: async () => {
        const rows = await db.narrativeSubmission.findMany({
          orderBy: { revision: "asc" },
          select: { ...narrativeSelect },
          where: {
            placementId: input.placementId,
            ...(input.adviserId
              ? { placement: { adviserId: input.adviserId } }
              : {}),
          },
        });
        return rows.map(toNarrative);
      },
    }),

  listStudentSectionContexts: (input) =>
    Effect.tryPromise({
      catch: (cause) =>
        asAppError(cause, "Could not read the section courses."),
      try: async () => {
        const enrollments = await db.courseEnrollment.findMany({
          select: { sectionCourseId: true },
          where: { profile: { userId: input.userId }, status: "active" },
        });
        return sectionContextOf(
          db,
          enrollments.map((row) => row.sectionCourseId)
        );
      },
    }),

  listWarSubmissions: (input) =>
    Effect.tryPromise({
      catch: (cause) =>
        asAppError(cause, "Could not read the signed revisions."),
      try: async () => {
        const report = await db.weeklyAccomplishmentReport.findFirst({
          select: { id: true, placement: { select: { adviserId: true } } },
          where: {
            id: input.reportId,
            ...(input.adviserId
              ? { placement: { adviserId: input.adviserId } }
              : {}),
          },
        });
        if (!report) {
          return [];
        }
        const rows = await db.warSubmission.findMany({
          orderBy: { revision: "desc" },
          select: {
            contentSha256: true,
            decidedAt: true,
            document: { select: fileSelect },
            id: true,
            recordedMinutes: true,
            returnReason: true,
            revision: true,
            status: true,
            submittedAt: true,
          },
          where: { reportId: report.id },
        });
        return rows.map((row): WarSubmissionHistoryRow => ({
          contentSha256: row.contentSha256,
          decidedAt: row.decidedAt?.toISOString() ?? null,
          id: row.id,
          recordedMinutes: row.recordedMinutes,
          returnReason: row.returnReason,
          revision: row.revision,
          signedFile: fileOf(row.document),
          status: row.status as WarSubmissionHistoryRow["status"],
          submittedAt: row.submittedAt.toISOString(),
        }));
      },
    }),

  listWarWeeks: (input) =>
    Effect.tryPromise({
      catch: (cause) => asAppError(cause, "Could not read the signed weeks."),
      try: async () => {
        const reports = await db.weeklyAccomplishmentReport.findMany({
          orderBy: { weekStart: "asc" },
          select: {
            ...warInclude,
            id: true,
            placement: {
              select: { companyName: true, id: true, studentName: true },
            },
            weekEnd: true,
            weekNumber: true,
            weekStart: true,
          },
          where: {
            placementId: input.placementId,
            ...(input.adviserId
              ? { placement: { adviserId: input.adviserId } }
              : {}),
          },
        });
        return reports.map(toWarWeek);
      },
    }),

  readStudentPlacement: (input) =>
    Effect.tryPromise({
      catch: (cause) => asAppError(cause, "Could not read the placement."),
      try: async (): Promise<StudentPlacementView | null> => {
        const profile = await db.studentProfile.findUnique({
          select: { id: true },
          where: { userId: input.userId },
        });
        if (!profile) {
          return null;
        }
        const select = {
          adviserId: true,
          clearanceId: true,
          companyName: true,
          id: true,
          narrativeSubmissions: {
            orderBy: { revision: "desc" },
            select: { status: true },
            take: 1,
          },
          completion: { select: { status: true } },
          program: { select: { code: true, ojtTargetMinutes: true } },
          sectionCourseCode: true,
          startsAt: true,
          status: true,
          supervisorName: true,
          wars: {
            select: { submissions: { select: { recordedMinutes: true } } },
          },
        } as const;
        const active = await db.placement.findFirst({
          select,
          where: { profileId: profile.id, status: "active" },
        });
        const record =
          active ??
          (await db.placement.findFirst({
            orderBy: { endsAt: "desc" },
            select,
            where: { profileId: profile.id, status: "completed" },
          }));
        if (!record) {
          return null;
        }
        const hours: PlacementHours = {
          recordedMinutes: recordedMinutesOf(record.wars),
          targetMinutes: record.program.ojtTargetMinutes,
        };
        const gate = hoursGate(hours);
        return {
          adviserName: await adviserNameOf(db, record.adviserId),
          companyName: record.companyName,
          hours,
          id: record.id,
          narrativeStatus: narrativeStatusOf(
            (record.narrativeSubmissions[0]?.status as
              | "in_review"
              | "returned"
              | "accepted"
              | undefined) ?? null
          ),
          ojtComplete:
            record.status === "completed" ||
            record.completion?.status === "completed",
          pefBlockedReason: gate.reason,
          pefOpen: gate.open,
          programCode: record.program.code,
          route: record.clearanceId ? "outside" : "portal",
          sectionCourseCode: record.sectionCourseCode,
          startedAt: record.startsAt.toISOString(),
          status: record.status as PlacementStatusView,
          supervisorName: record.supervisorName,
        };
      },
    }),

  readWarWeek: (input) =>
    Effect.tryPromise({
      catch: (cause) => asAppError(cause, "Could not read the weekly report."),
      try: async () => {
        const report = await db.weeklyAccomplishmentReport.findFirst({
          select: {
            ...warInclude,
            id: true,
            placement: {
              select: {
                adviserId: true,
                companyName: true,
                id: true,
                studentName: true,
              },
            },
            weekEnd: true,
            weekNumber: true,
            weekStart: true,
          },
          where: {
            id: input.reportId,
            ...(input.adviserId
              ? { placement: { adviserId: input.adviserId } }
              : {}),
          },
        });
        return report ? toWarWeek(report) : null;
      },
    }),
});
