import {
  manilaDateOnly,
  weekdayOfDateOnly,
} from "@core/modules/ojt-records/domain/time-calendar";
import type {
  WarDayStatusKey,
  WarDayStatusMap,
  WarDerivedDay,
  WarReportStatus,
  WarRestProblemReason,
} from "@core/modules/ojt-records/domain/war-report";
import {
  decodeWarDayStatuses,
  decodeWarSummary,
  deriveWarDays,
  encodeWarDayStatuses,
  encodeWarSummary,
  isWarDayStatusKey,
  normalizeWarWeek,
  warAuthorizedWeekStarts,
  warCompletionIssueReasons,
  warContentHash,
  warDateAuthorized,
  warLockedReason,
  warRestProblem,
  warStatusEditable,
  warUpperDate,
  warWeekDays,
  warWeekEnd,
  warWeekNumber,
} from "@core/modules/ojt-records/domain/war-report";
import type { Actor } from "@core/shared/actor";
import { DateTime, Effect } from "effect";

import { recordOjtAudits } from "./ojt-event-recording";
import { authorizeOjtRecords as authorize } from "./ojt-records-authorize";
import {
  ojtRecordsConflictError,
  ojtRecordsDatabaseError,
  ojtRecordsForbiddenError,
  ojtRecordsValidationError,
} from "./ojt-records-errors";
import type { OjtRecordsValidationIssue } from "./ojt-records-errors";
import { WarRepository } from "./ports/war-repository";
import type {
  WarHistoryEntry,
  WarJournalEntry,
  WarPlacementContext,
  WarReportRecord,
  WarStructuredSnapshot,
  WarTimeRecordRow,
} from "./ports/war-repository";
import { inOjtRecordsTransaction } from "./transaction";
import { readWorkCreditSummary } from "./work-records";
import type { WorkCreditSummaryView } from "./work-records";

const warSignedFileMaxBytes = 10 * 1024 * 1024;
const checksumPattern = /^[0-9a-f]{64}$/u;

export interface StudentWarOverviewReport {
  readonly reviewFeedback: string | null;
  readonly reviewedAt: string | null;
  readonly slug: string;
  readonly status: WarReportStatus;
  readonly submittedAt: string | null;
}

export interface StudentWarOverviewWeek {
  readonly approvedMinutes: number;
  readonly creditedMinutes: number | null;
  readonly feedbackPreview: string | null;
  readonly hasTimeRecords: boolean;
  readonly report: StudentWarOverviewReport | null;
  readonly statusCounts: Readonly<Record<string, number>>;
  readonly totalMinutes: number;
  readonly weekEnd: string;
  readonly weekNumber: number;
  readonly weekStart: string;
}

export interface StudentWarOverviewBlocked {
  readonly blockedCode:
    | "before_start"
    | "missing_start"
    | "no_placement"
    | "placement_inactive";
  readonly blockedReason: string;
  readonly kind: "blocked";
  readonly today: string;
}

export interface StudentWarOverviewEmpty {
  readonly emptyReason: string;
  readonly kind: "empty";
  readonly placement: WarPlacementContext;
  readonly today: string;
}

export interface StudentWarOverviewReady {
  readonly kind: "ready";
  readonly placement: WarPlacementContext;
  readonly today: string;
  readonly weeks: readonly StudentWarOverviewWeek[];
}

export type StudentWarOverviewView =
  | StudentWarOverviewBlocked
  | StudentWarOverviewEmpty
  | StudentWarOverviewReady;

export interface StudentWarDay {
  readonly accomplishment: string;
  readonly authorized: boolean;
  readonly breakMinutes: number;
  readonly date: string;
  readonly dayStatus: WarDayStatusKey | null;
  readonly isFuture: boolean;
  readonly netMinutes: number;
  readonly records: readonly WarTimeRecordRow[];
  readonly statuses: readonly string[];
  readonly timeIn: string | null;
  readonly timeOut: string | null;
  readonly weekday: number;
  readonly worked: boolean;
}

export interface StudentWarHistoryEntry extends WarHistoryEntry {
  readonly synthetic: boolean;
}

export interface StudentWarWeekBlocked {
  readonly blockedCode:
    | "before_start"
    | "invalid_week"
    | "missing_start"
    | "no_placement"
    | "outside_bounds"
    | "placement_inactive";
  readonly blockedReason: string;
  readonly kind: "blocked";
  readonly today: string;
}

export interface StudentWarWeekReady {
  readonly accomplishments: Readonly<Record<string, string>>;
  readonly allTimeRecordsDraft: boolean;
  readonly approvedMinutes: number;
  readonly canSubmit: boolean;
  readonly contentHash: string;
  readonly copyJournal: WarJournalEntry | null;
  readonly creditedMinutes: number | null;
  readonly dayStatuses: import("../domain/war-report").WarDayStatusMap;
  readonly days: readonly StudentWarDay[];
  readonly editable: boolean;
  readonly history: readonly StudentWarHistoryEntry[];
  readonly journalEntries: readonly WarJournalEntry[];
  readonly kind: "ready";
  readonly legacySummary: string | null;
  readonly lockedReason: string | null;
  readonly placement: WarPlacementContext;
  readonly report: WarReportRecord | null;
  readonly restProblem: WarRestProblemReason | null;
  readonly status: WarReportStatus | "none";
  readonly today: string;
  readonly totalMinutes: number;
  readonly weekEnd: string;
  readonly weekNumber: number;
  readonly weekStart: string;
  readonly workedDays: number;
}

export type StudentWarWeekView = StudentWarWeekBlocked | StudentWarWeekReady;

export interface StudentWarSaveResult {
  readonly changedDates: readonly string[];
  readonly created: boolean;
  readonly filledDayCount: number;
  readonly status: WarReportStatus;
  readonly updatedAt: string;
  readonly weekEnd: string;
  readonly weekStart: string;
  readonly workedDayCount: number;
}

export interface StudentWarSubmitResult {
  readonly adviserName: string | null;
  readonly contentHash: string;
  readonly documentId: string;
  readonly fileName: string;
  readonly previousFileName: string | null;
  readonly revision: number;
  readonly sizeBytes: number;
  readonly status: "submitted";
  readonly submittedAt: string | null;
  readonly unchangedContent: boolean;
  readonly weekEnd: string;
  readonly weekStart: string;
}

const monthNames = [
  "Jan",
  "Feb",
  "Mar",
  "Apr",
  "May",
  "Jun",
  "Jul",
  "Aug",
  "Sep",
  "Oct",
  "Nov",
  "Dec",
] as const;

const dateLabel = (value: string) => {
  const [year = 0, month = 1, day = 1] = value.split("-").map(Number);

  return `${monthNames[month - 1] ?? ""} ${day}, ${year}`;
};

const startDateOf = (placement: WarPlacementContext) =>
  placement.officialStartDate ??
  manilaDateOnly(new Date(placement.confirmedAt));

const isStudent = (actor: Actor) => actor.role === "student";

const ensureStudent = (actor: Actor) =>
  isStudent(actor)
    ? Effect.void
    : Effect.fail(ojtRecordsForbiddenError("weekly_reports_student_only"));

interface PlacementGateBlocked {
  readonly blockedCode:
    | "before_start"
    | "missing_start"
    | "no_placement"
    | "placement_inactive";
  readonly blockedReason: string;
  readonly kind: "blocked";
  readonly today: string;
}

const placementBlock = (
  placement: WarPlacementContext | null,
  today: string
) => {
  if (placement === null) {
    return {
      blockedCode: "no_placement",
      blockedReason:
        "You do not have a placement yet. Weekly reports open when your placement is active.",
      kind: "blocked",
      today,
    } satisfies PlacementGateBlocked;
  }

  if (placement.status === "inactive") {
    return {
      blockedCode: "placement_inactive",
      blockedReason:
        "Your placement is paused. Weekly reports stay read-only until your adviser resumes it.",
      kind: "blocked",
      today,
    } satisfies PlacementGateBlocked;
  }

  if (
    placement.status === "completed" ||
    placement.status === "cancelled" ||
    placement.status === "terminated"
  ) {
    return {
      blockedCode: "placement_inactive",
      blockedReason:
        "This placement is completed or ended. Weekly reports are no longer open for editing.",
      kind: "blocked",
      today,
    } satisfies PlacementGateBlocked;
  }

  if (
    placement.officialStartDate === null &&
    placement.confirmedAt.length === 0
  ) {
    return {
      blockedCode: "missing_start",
      blockedReason:
        "Your official start date is not set yet. Ask your adviser to confirm the deployment start date.",
      kind: "blocked",
      today,
    } satisfies PlacementGateBlocked;
  }

  const startDate = startDateOf(placement);

  if (today < startDate) {
    return {
      blockedCode: "before_start",
      blockedReason: `Weekly reports open after your official start date on ${dateLabel(startDate)}.`,
      kind: "blocked",
      today,
    } satisfies PlacementGateBlocked;
  }

  return { kind: "ready", placement } satisfies {
    readonly kind: "ready";
    readonly placement: WarPlacementContext;
  };
};

const conflictFromGate = (
  placement: WarPlacementContext | null,
  gate: PlacementGateBlocked
) => {
  if (gate.blockedCode === "no_placement") {
    return ojtRecordsConflictError("war_no_placement");
  }

  if (gate.blockedCode === "missing_start") {
    return ojtRecordsConflictError("war_missing_start");
  }

  if (gate.blockedCode === "before_start") {
    return ojtRecordsConflictError("war_before_start", {
      startDate: placement === null ? "" : startDateOf(placement),
    });
  }

  if (placement?.status === "inactive") {
    return ojtRecordsConflictError("war_placement_paused");
  }

  return ojtRecordsConflictError("war_placement_completed_or_ended");
};

const upperDateFor = (placement: WarPlacementContext, today: string) =>
  warUpperDate({
    completedDate: placement.endedOn,
    officialCompletionDate: placement.officialCompletionDate,
    today,
  });

const statusCountsOf = (records: readonly WarTimeRecordRow[]) => {
  const counts: Record<string, number> = {};

  for (const record of records) {
    counts[record.status] = (counts[record.status] ?? 0) + 1;
  }

  return counts;
};

const weeklyCreditedMinutes = (
  credit: WorkCreditSummaryView | null,
  approvedMinutes: number
) => {
  if (credit === null || credit.officialMinutes <= 0) {
    return 0;
  }

  if (credit.approvedMinutes <= 0) {
    return 0;
  }

  return Math.min(
    credit.officialMinutes,
    Math.round(
      (approvedMinutes * credit.officialMinutes) / credit.approvedMinutes
    )
  );
};

const compareText = (left: string, right: string) => {
  if (left < right) {
    return -1;
  }

  if (left > right) {
    return 1;
  }

  return 0;
};

const sortHistory = (rows: readonly StudentWarHistoryEntry[]) =>
  rows.toSorted((left, right) => {
    if (left.createdAt !== right.createdAt) {
      return left.createdAt < right.createdAt ? -1 : 1;
    }

    return compareText(left.id, right.id);
  });

const syntheticHistory = (
  report: WarReportRecord,
  creditedMinutes: number | null
) => {
  const rows: StudentWarHistoryEntry[] = [];

  if (report.submittedAt !== null) {
    rows.push({
      action: "weekly_report.submit",
      actorName: null,
      actorRole: "student",
      changedDays: [],
      contentSha256: report.supportingFile?.checksumSha256 ?? null,
      createdAt: report.submittedAt,
      documentId: report.supportingFile?.documentId ?? null,
      fileName: report.supportingFile?.fileName ?? null,
      id: `synthetic-submit-${report.id}`,
      outcome: "done",
      reason: null,
      recordedMinutes: null,
      revision: 1,
      synthetic: true,
    });
  }

  if (report.reviewedAt !== null) {
    const approved = report.status === "approved";
    const rejected = report.status === "rejected";

    let action:
      | "weekly_report.record"
      | "weekly_report.reject"
      | "weekly_report.return" = "weekly_report.return";

    if (approved) {
      action = "weekly_report.record";
    } else if (rejected) {
      action = "weekly_report.reject";
    }

    rows.push({
      action,
      actorName: report.reviewedByName,
      actorRole: "adviser",
      changedDays: [],
      contentSha256: null,
      createdAt: report.reviewedAt,
      documentId: null,
      fileName: null,
      id: `synthetic-decision-${report.id}`,
      outcome: "done",
      reason: report.reviewFeedback,
      recordedMinutes: approved ? creditedMinutes : null,
      revision: null,
      synthetic: true,
    });
  }

  return rows;
};

export const readStudentWarOverview = Effect.fn(
  "ojt-records.readStudentWarOverview"
)(function* readStudentWarOverview(input: { actor: Actor }) {
  yield* authorize({
    action: "read",
    actor: input.actor,
    resource: "weekly_report",
    targetType: "weekly_report",
  });
  yield* ensureStudent(input.actor);
  const repository = yield* WarRepository;
  const today = manilaDateOnly(yield* DateTime.nowAsDate);

  const placement = yield* repository.readPlacementContext({
    actorId: input.actor.userId,
  });

  const gate = placementBlock(placement, today);

  if (gate.kind === "blocked") {
    return {
      blockedCode: gate.blockedCode,
      blockedReason: gate.blockedReason,
      kind: "blocked",
      today,
    } satisfies StudentWarOverviewBlocked;
  }

  const activePlacement = gate.placement;
  const officialStartDate = startDateOf(activePlacement);

  const upperDate = upperDateFor(activePlacement, today);

  const authorizedWeeks = warAuthorizedWeekStarts({
    officialStartDate,
    upperDate,
  });

  const [reports, records] = yield* Effect.all([
    repository.listReports({ placementId: activePlacement.id }),
    repository.listTimeRecords({ placementId: activePlacement.id }),
  ]);

  const hasApprovedReport = reports.some(
    (report) => report.status === "approved"
  );

  const credit = hasApprovedReport
    ? yield* readWorkCreditSummary({
        actor: input.actor,
        placementId: activePlacement.id,
      })
    : null;

  const weeks: StudentWarOverviewWeek[] = authorizedWeeks.map((weekStart) => {
    const weekEnd = warWeekEnd(weekStart);
    const report = reports.find((row) => row.weekStart === weekStart) ?? null;

    const weekRecords = records.filter(
      (row) => row.workDate >= weekStart && row.workDate <= weekEnd
    );

    const approvedMinutes = weekRecords
      .filter((row) => row.status === "approved")
      .reduce((total, row) => total + row.renderedMinutes, 0);

    const totalMinutes = weekRecords.reduce(
      (total, row) => total + row.renderedMinutes,
      0
    );

    return {
      approvedMinutes,
      creditedMinutes:
        report?.status === "approved"
          ? weeklyCreditedMinutes(credit, approvedMinutes)
          : null,
      feedbackPreview: report?.reviewFeedback ?? null,
      hasTimeRecords: weekRecords.length > 0,
      report:
        report === null
          ? null
          : {
              reviewFeedback: report.reviewFeedback,
              reviewedAt: report.reviewedAt,
              slug: report.slug,
              status: report.status,
              submittedAt: report.submittedAt,
            },
      statusCounts: statusCountsOf(weekRecords),
      totalMinutes,
      weekEnd,
      weekNumber: warWeekNumber(officialStartDate, weekStart),
      weekStart,
    };
  });

  const hasWorkedWeek = weeks.some(
    (week) => week.hasTimeRecords || week.report !== null
  );

  if (!hasWorkedWeek) {
    return {
      emptyReason:
        "You have no attendance in your authorized weeks yet. Record time in Time records, then start a weekly report.",
      kind: "empty",
      placement: activePlacement,
      today,
    } satisfies StudentWarOverviewEmpty;
  }

  return {
    kind: "ready",
    placement: activePlacement,
    today,
    weeks,
  } satisfies StudentWarOverviewReady;
});

export const readStudentWarWeek = Effect.fn("ojt-records.readStudentWarWeek")(
  function* readStudentWarWeek(input: {
    actor: Actor;
    copyJournalSlug: string | null;
    week: string;
  }) {
    yield* authorize({
      action: "read",
      actor: input.actor,
      resource: "weekly_report",
      targetType: "weekly_report",
    });
    yield* ensureStudent(input.actor);
    const repository = yield* WarRepository;
    const today = manilaDateOnly(yield* DateTime.nowAsDate);
    const weekStart = normalizeWarWeek(input.week);

    if (weekStart === null) {
      return {
        blockedCode: "invalid_week",
        blockedReason: "Choose a valid week date to open its weekly report.",
        kind: "blocked",
        today,
      } satisfies StudentWarWeekBlocked;
    }

    const placement = yield* repository.readPlacementContext({
      actorId: input.actor.userId,
    });

    const gate = placementBlock(placement, today);

    if (gate.kind === "blocked") {
      return gate satisfies StudentWarWeekBlocked;
    }

    const activePlacement = gate.placement;
    const officialStartDate = startDateOf(activePlacement);
    const upperDate = upperDateFor(activePlacement, today);

    const authorizedWeeks = warAuthorizedWeekStarts({
      officialStartDate,
      upperDate,
    });

    if (!authorizedWeeks.includes(weekStart)) {
      return {
        blockedCode: "outside_bounds",
        blockedReason:
          "That week falls outside your authorized placement dates. Weekly reports cover Sunday to Saturday weeks from your official start through today or the recorded placement end.",
        kind: "blocked",
        today,
      } satisfies StudentWarWeekBlocked;
    }

    const weekEnd = warWeekEnd(weekStart);

    const report = yield* repository.readReport({
      placementId: activePlacement.id,
      weekStart,
    });

    const [records, journalEntries] = yield* Effect.all([
      repository.listTimeRecords({
        placementId: activePlacement.id,
        weekEnd,
        weekStart,
      }),
      repository.listJournalEntries({
        placementId: activePlacement.id,
        weekEnd,
        weekStart,
      }),
    ]);

    const rawHistory =
      report === null
        ? []
        : yield* repository.listReportHistory({ reportSlug: report.slug });

    const decoded = decodeWarSummary(report?.summary);
    const dayStatuses = decodeWarDayStatuses(report?.dayStatuses) ?? {};
    const derivedDays = deriveWarDays(weekStart, records);

    const days: StudentWarDay[] = derivedDays.map((day) => ({
      accomplishment: decoded.accomplishments[day.date] ?? "",
      authorized: warDateAuthorized({
        date: day.date,
        officialStartDate,
        upperDate,
      }),
      breakMinutes: day.breakMinutes,
      date: day.date,
      dayStatus: dayStatuses[day.date] ?? (day.worked ? "worked" : null),
      isFuture: day.date > today,
      netMinutes: day.netMinutes,
      records: day.records,
      statuses: day.statuses,
      timeIn: day.timeIn,
      timeOut: day.timeOut,
      weekday: weekdayOfDateOnly(day.date),
      worked: day.worked,
    }));

    const workedDays = derivedDays.filter((day) => day.worked).length;

    const totalMinutes = records.reduce(
      (total, record) => total + record.renderedMinutes,
      0
    );

    const approvedMinutes = records
      .filter((record) => record.status === "approved")
      .reduce((total, record) => total + record.renderedMinutes, 0);

    const status = report?.status ?? "none";
    const editable = report === null || warStatusEditable(report.status);

    const contentHash = warContentHash({
      accomplishments: decoded.accomplishments,
      dayStatuses,
      days: derivedDays,
      placementId: activePlacement.id,
      studentId: activePlacement.studentId,
      weekStart,
    });

    const credit =
      status === "approved"
        ? yield* readWorkCreditSummary({
            actor: input.actor,
            placementId: activePlacement.id,
          })
        : null;

    const creditedMinutes =
      status === "approved"
        ? weeklyCreditedMinutes(credit, approvedMinutes)
        : null;

    const copySlug = input.copyJournalSlug?.trim() ?? "";

    const copyJournal =
      copySlug.length === 0
        ? null
        : (journalEntries.find((entry) => entry.id === copySlug) ?? null);

    const workedDates = derivedDays
      .filter((day) => day.worked)
      .map((day) => day.date);

    const restProblem = warRestProblem({
      officialStartDate,
      statuses: dayStatuses,
      upperDate,
      weekEnd,
      weekStart,
      workedDates,
    });

    const history: StudentWarHistoryEntry[] = rawHistory.map((entry) => ({
      ...entry,
      synthetic: false,
    }));

    if (report !== null) {
      const hasSubmit = history.some(
        (entry) => entry.action === "weekly_report.submit"
      );

      const hasDecision = history.some(
        (entry) =>
          entry.action === "weekly_report.record" ||
          entry.action === "weekly_report.return" ||
          entry.action === "weekly_report.reject" ||
          entry.action === "weekly_report.rejected"
      );

      const extras = syntheticHistory(report, creditedMinutes).filter((entry) =>
        entry.action === "weekly_report.submit" ? !hasSubmit : !hasDecision
      );

      history.push(...extras);
    }

    return {
      accomplishments: decoded.accomplishments,
      allTimeRecordsDraft:
        records.length > 0 && records.every((row) => row.status === "draft"),
      approvedMinutes,
      canSubmit: editable,
      contentHash,
      copyJournal,
      creditedMinutes,
      dayStatuses,
      days,
      editable,
      history: sortHistory(history),
      journalEntries,
      kind: "ready",
      legacySummary: decoded.legacySummary,
      lockedReason: report === null ? null : warLockedReason(report.status),
      placement: activePlacement,
      report,
      restProblem,
      status,
      today,
      totalMinutes,
      weekEnd,
      weekNumber: warWeekNumber(officialStartDate, weekStart),
      weekStart,
      workedDays,
    } satisfies StudentWarWeekReady;
  }
);

const mergeDraftAccomplishments = (input: {
  days: readonly { accomplishments: string; workDate: string }[];
  oldAccomplishments: Readonly<Record<string, string>>;
  workedDates: readonly string[];
}) => {
  const next: Record<string, string> = {};

  for (const date of input.workedDates) {
    const oldValue = (input.oldAccomplishments[date] ?? "").trim();

    if (oldValue.length > 0) {
      next[date] = oldValue;
    }
  }

  for (const entry of input.days) {
    if (!input.workedDates.includes(entry.workDate)) {
      continue;
    }

    const value = entry.accomplishments.trim();

    next[entry.workDate] = value.length > 0 ? value : "";
  }

  return next;
};

const startDraftStatuses = (oldStatuses: WarDayStatusMap) => {
  const nextStatuses: Record<string, WarDayStatusKey> = {};

  for (const [date, status] of Object.entries(oldStatuses)) {
    if (status !== undefined) {
      nextStatuses[date] = status;
    }
  }

  return nextStatuses;
};

const applyDraftStatusInputs = (
  nextStatuses: Record<string, WarDayStatusKey>,
  days: readonly {
    status?: WarDayStatusKey | null | undefined;
    workDate: string;
  }[]
) => {
  for (const day of days) {
    if (day.status === null) {
      Reflect.deleteProperty(nextStatuses, day.workDate);
      continue;
    }

    if (day.status === undefined) {
      continue;
    }

    if (!isWarDayStatusKey(day.status)) {
      return false;
    }

    nextStatuses[day.workDate] = day.status;
  }

  return true;
};

export const saveStudentWarDraft = Effect.fn("ojt-records.saveStudentWarDraft")(
  function* saveStudentWarDraft(input: {
    actor: Actor;
    days: readonly {
      accomplishments: string;
      status?: WarDayStatusKey | null | undefined;
      workDate: string;
    }[];
    weekStart: string;
  }) {
    yield* authorize({
      action: "create",
      actor: input.actor,
      resource: "weekly_report",
      targetType: "weekly_report",
    });
    yield* ensureStudent(input.actor);
    const weekStart = normalizeWarWeek(input.weekStart);

    if (weekStart === null) {
      return yield* ojtRecordsValidationError("war_week_invalid_save", {
        field: "weekStart",
      });
    }

    const repository = yield* WarRepository;
    const today = manilaDateOnly(yield* DateTime.nowAsDate);

    const placement = yield* repository.readPlacementContext({
      actorId: input.actor.userId,
    });

    const gate = placementBlock(placement, today);

    if (gate.kind === "blocked") {
      return yield* conflictFromGate(placement, gate);
    }

    const activePlacement = gate.placement;
    const officialStartDate = startDateOf(activePlacement);
    const upperDate = upperDateFor(activePlacement, today);

    const authorizedWeeks = warAuthorizedWeekStarts({
      officialStartDate,
      upperDate,
    });

    if (!authorizedWeeks.includes(weekStart)) {
      return yield* ojtRecordsValidationError("war_week_outside_authorized", {
        field: "weekStart",
      });
    }

    const weekEnd = warWeekEnd(weekStart);

    const [report, records] = yield* Effect.all([
      repository.readReport({
        placementId: activePlacement.id,
        weekStart,
      }),
      repository.listTimeRecords({
        placementId: activePlacement.id,
        weekEnd,
        weekStart,
      }),
    ]);

    if (report !== null && !warStatusEditable(report.status)) {
      return yield* ojtRecordsConflictError("war_report_locked", {
        status: report.status,
      });
    }

    const derivedDays = deriveWarDays(weekStart, records);

    const workedDates = derivedDays
      .filter((day) => day.worked)
      .map((day) => day.date);

    const oldDecoded = decodeWarSummary(report?.summary);

    const next = mergeDraftAccomplishments({
      days: input.days,
      oldAccomplishments: oldDecoded.accomplishments,
      workedDates,
    });

    const allDates = new Set([
      ...workedDates,
      ...input.days.map((day) => day.workDate),
      ...Object.keys(oldDecoded.accomplishments),
      ...Object.keys(next),
    ]);

    const oldStatuses = decodeWarDayStatuses(report?.dayStatuses) ?? {};
    const nextStatuses = startDraftStatuses(oldStatuses);

    if (!applyDraftStatusInputs(nextStatuses, input.days)) {
      return yield* ojtRecordsValidationError("war_draft_invalid");
    }

    for (const date of workedDates) {
      nextStatuses[date] = "worked";
    }

    const changedDates = [...allDates]
      .filter(
        (date) =>
          oldStatuses[date] !== nextStatuses[date] ||
          (oldDecoded.accomplishments[date] ?? "").trim() !==
            (next[date] ?? "").trim()
      )
      .toSorted();

    const weekDays = new Set(warWeekDays(weekStart));
    const outsideWeek = [...allDates].find((date) => !weekDays.has(date));

    if (outsideWeek !== undefined) {
      return yield* ojtRecordsValidationError("war_report_day_outside_week", {
        field: `accomplishment_${outsideWeek}`,
      });
    }

    const saved = yield* inOjtRecordsTransaction(
      "save_report_draft",
      Effect.gen(function* saveWarReportDraftTransaction() {
        const outcome = yield* repository.saveDraft({
          actorId: input.actor.userId,
          changedDates,
          dayStatuses: encodeWarDayStatuses(nextStatuses),
          placementId: activePlacement.id,
          summary: encodeWarSummary(next),
          weekEnd,
          weekStart,
        });

        yield* recordOjtAudits(outcome.auditEvents, "save_report_draft");

        return {
          created: outcome.created,
          report: outcome.report,
        };
      })
    );

    if (saved === undefined) {
      return yield* ojtRecordsDatabaseError("save_report_draft");
    }

    return {
      changedDates,
      created: saved.created,
      filledDayCount: workedDates.filter(
        (date) => (next[date] ?? "").trim().length > 0
      ).length,
      status: saved.report.status,
      updatedAt: saved.report.updatedAt,
      weekEnd,
      weekStart,
      workedDayCount: workedDates.length,
    } satisfies StudentWarSaveResult;
  }
);

const submitValidationIssues = (
  input: {
    acknowledgment: boolean;
    file: {
      checksumSha256: string;
      fileName: string;
      mimeType: string;
      sizeBytes: number;
      storageKey: string;
    };
  },
  records: readonly WarTimeRecordRow[],
  derivedDays: readonly WarDerivedDay[],
  accomplishments: Readonly<Record<string, string>>
) => {
  const issues: OjtRecordsValidationIssue[] = [];

  if (records.length === 0) {
    issues.push({
      field: "timeRecords",
      reason: "war_report_time_records_missing",
    });
  } else if (records.every((record) => record.status === "draft")) {
    issues.push({
      field: "timeRecords",
      reason: "war_report_time_records_draft",
    });
  }

  issues.push(...warCompletionIssueReasons(derivedDays, accomplishments));

  if (!input.acknowledgment) {
    issues.push({
      field: "acknowledgment",
      reason: "war_acknowledgment_required",
    });
  }

  const { file } = input;
  const fileName = file.fileName.trim();

  const fileInvalid =
    fileName.length === 0 ||
    file.sizeBytes <= 0 ||
    file.sizeBytes > warSignedFileMaxBytes ||
    file.mimeType.toLowerCase() !== "application/pdf" ||
    file.storageKey.trim().length === 0 ||
    !checksumPattern.test(file.checksumSha256);

  if (fileInvalid) {
    issues.push({
      field: "signedFile",
      reason: "war_signed_pdf_invalid",
    });
  }

  return issues;
};

export const submitStudentWarReport = Effect.fn(
  "ojt-records.submitStudentWarReport"
)(function* submitStudentWarReport(input: {
  actor: Actor;
  acknowledgment: boolean;
  contentHash: string;
  file: {
    checksumSha256: string;
    fileName: string;
    mimeType: string;
    sizeBytes: number;
    storageKey: string;
  };
  weekStart: string;
}) {
  yield* authorize({
    action: "create",
    actor: input.actor,
    resource: "weekly_report",
    targetType: "weekly_report",
  });
  yield* ensureStudent(input.actor);
  const weekStart = normalizeWarWeek(input.weekStart);

  if (weekStart === null) {
    return yield* ojtRecordsValidationError("war_week_invalid_submit", {
      field: "weekStart",
    });
  }

  const repository = yield* WarRepository;
  const today = manilaDateOnly(yield* DateTime.nowAsDate);

  const placement = yield* repository.readPlacementContext({
    actorId: input.actor.userId,
  });

  const gate = placementBlock(placement, today);

  if (gate.kind === "blocked") {
    return yield* conflictFromGate(placement, gate);
  }

  const activePlacement = gate.placement;
  const officialStartDate = startDateOf(activePlacement);
  const upperDate = upperDateFor(activePlacement, today);

  const authorizedWeeks = warAuthorizedWeekStarts({
    officialStartDate,
    upperDate,
  });

  if (!authorizedWeeks.includes(weekStart)) {
    return yield* ojtRecordsValidationError("war_week_outside_authorized", {
      field: "weekStart",
    });
  }

  const weekEnd = warWeekEnd(weekStart);

  const [report, records] = yield* Effect.all([
    repository.readReport({
      placementId: activePlacement.id,
      weekStart,
    }),
    repository.listTimeRecords({
      placementId: activePlacement.id,
      weekEnd,
      weekStart,
    }),
  ]);

  if (report !== null && !warStatusEditable(report.status)) {
    return yield* ojtRecordsConflictError("war_report_locked", {
      status: report.status,
    });
  }

  const { file } = input;
  const fileName = file.fileName.trim();
  const decoded = decodeWarSummary(report?.summary);
  const dayStatuses = decodeWarDayStatuses(report?.dayStatuses) ?? {};
  const derivedDays = deriveWarDays(weekStart, records);

  const issues = submitValidationIssues(
    input,
    records,
    derivedDays,
    decoded.accomplishments
  );

  if (issues.length > 0) {
    return yield* ojtRecordsValidationError("war_report_invalid", { issues });
  }

  const currentHash = warContentHash({
    accomplishments: decoded.accomplishments,
    dayStatuses,
    days: derivedDays,
    placementId: activePlacement.id,
    studentId: activePlacement.studentId,
    weekStart,
  });

  if (input.contentHash.trim().toLowerCase() !== currentHash) {
    return yield* ojtRecordsValidationError("war_report_content_hash_changed", {
      issues: [{ field: "contentHash", reason: "war_content_hash_stale" }],
    });
  }

  const structuredSnapshot = {
    accomplishments: decoded.accomplishments,
    contentHash: currentHash,
    dayStatuses,
    days: derivedDays.map((day) => ({
      breakMinutes: day.breakMinutes,
      date: day.date,
      netMinutes: day.netMinutes,
      records: day.records.map((record) => ({
        breakMinutes: record.breakMinutes,
        renderedMinutes: record.renderedMinutes,
        slug: record.slug,
        status: record.status,
        timeIn: record.timeIn,
        timeOut: record.timeOut,
      })),
      statuses: day.statuses,
      timeIn: day.timeIn,
      timeOut: day.timeOut,
      worked: day.worked,
    })),
    placementId: activePlacement.id,
    studentId: activePlacement.studentId,
    weekEnd,
    weekStart,
  } satisfies WarStructuredSnapshot;

  const saved = yield* inOjtRecordsTransaction(
    "submit_signed_report",
    Effect.gen(function* submitWarReportTransaction() {
      const outcome = yield* repository.submitReport({
        actorId: input.actor.userId,
        checksumSha256: file.checksumSha256,
        contentHash: currentHash,
        dayStatuses,
        fileName,
        mimeType: "application/pdf",
        placementId: activePlacement.id,
        sizeBytes: file.sizeBytes,
        storageKey: file.storageKey.trim(),
        structuredSnapshot,
        summary: encodeWarSummary(decoded.accomplishments),
        weekEnd,
        weekStart,
      });

      yield* recordOjtAudits(outcome.auditEvents, "submit_signed_report");

      return {
        created: outcome.created,
        file: outcome.file,
        previousFile: outcome.previousFile,
        report: outcome.report,
        revision: outcome.revision,
        unchangedContent: outcome.unchangedContent,
      };
    })
  );

  if (saved === undefined) {
    return yield* ojtRecordsDatabaseError("submit_signed_report");
  }

  return {
    adviserName: activePlacement.adviserName,
    contentHash: currentHash,
    documentId: saved.file.documentId,
    fileName: saved.file.fileName,
    previousFileName: saved.previousFile?.fileName ?? null,
    revision: saved.revision,
    sizeBytes: saved.file.sizeBytes,
    status: "submitted",
    submittedAt: saved.report.submittedAt,
    unchangedContent: saved.unchangedContent,
    weekEnd,
    weekStart,
  } satisfies StudentWarSubmitResult;
});
