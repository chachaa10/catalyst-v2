import { weekNumberFor } from "@core/modules/ojt-records/domain/records-workflow";
import {
  addDaysToDateOnly,
  dateOnlyToUtc,
  endOfWeekDateOnly,
  isValidDateOnly,
  manilaDateOnly,
  manilaDateTimeParts,
  startOfWeekDateOnly,
  weekdayOfDateOnly,
} from "@core/modules/ojt-records/domain/time-calendar";
import {
  parseScheduleTimeRange,
  parseScheduleWeekdays,
  validateTimeEntry,
} from "@core/modules/ojt-records/domain/time-record";
import type { TimeIntervalInput } from "@core/modules/ojt-records/domain/time-record";
import type { Actor } from "@core/shared/actor";
import { DateTime, Effect } from "effect";

import { recordOjtAudits } from "./ojt-event-recording";
import { authorizeOjtRecords as authorize } from "./ojt-records-authorize";
import {
  ojtRecordsConflictError,
  ojtRecordsValidationError,
} from "./ojt-records-errors";
import { TimeRecordRepository } from "./ports/time-record-repository";
import type {
  TimePlacementView,
  TimePrefillView,
  TimeRecordRowView,
} from "./ports/time-record-repository";
import { inOjtRecordsTransaction } from "./transaction";

export interface TimeDayView {
  readonly date: string;
  readonly excessMinutes: number;
  readonly isFuture: boolean;
  readonly isToday: boolean;
  readonly offSchedule: boolean;
  readonly records: TimeRecordRowView[];
  readonly totalRenderedMinutes: number;
}

export interface TimeWorkspaceBlocked {
  readonly blockedReason: string;
  readonly dailyLimitMinutes: number;
  readonly kind: "blocked";
  readonly today: string;
}

export interface TimeWorkspaceReady {
  readonly blockedReason: string | null;
  readonly canEdit: boolean;
  readonly dailyLimitMinutes: number;
  readonly days: TimeDayView[];
  readonly kind: "ready";
  readonly latestRecord: TimePrefillView | null;
  readonly nextWeek: string;
  readonly placement: TimePlacementView;
  readonly prevWeek: string;
  readonly scheduledWeekdays: readonly number[];
  readonly selectedDate: string;
  readonly selectedRecord: TimeRecordRowView | null;
  readonly today: string;
  readonly usualSchedule: { endTime: string; startTime: string } | null;
  readonly weekApprovedMinutes: number;
  readonly weekEnd: string;
  readonly weekNumber: number | null;
  readonly weekStart: string;
  readonly weekTotalMinutes: number;
}

export type TimeWorkspaceView = TimeWorkspaceBlocked | TimeWorkspaceReady;

const placementBlockedReason = (status: string) => {
  if (status === "active") {
    return null;
  }

  if (status === "inactive") {
    return "Your placement is paused. Time records are read-only until your adviser resumes it.";
  }

  if (status === "pending_requirements" || status === "pending_deployment") {
    return "Your placement is not active yet. Time records open after deployment is confirmed.";
  }

  if (status === "completed") {
    return "This placement is completed. Time records are read-only.";
  }

  return "This placement has ended. Time records are read-only.";
};

const placementConflictReasonFor = (status: string) => {
  if (status === "inactive") {
    return "time_placement_paused" as const;
  }

  if (status === "pending_requirements" || status === "pending_deployment") {
    return "time_placement_not_deployed" as const;
  }

  if (status === "completed") {
    return "time_placement_completed" as const;
  }

  return "time_placement_ended" as const;
};

const withExcess = (row: TimeRecordRowView, dailyLimitMinutes: number) => ({
  ...row,
  excessMinutes: Math.max(0, row.renderedMinutes - dailyLimitMinutes),
});

const resolveWeekStart = (input: {
  latestRecord: TimePrefillView | null;
  requestedWeek: string;
  today: string;
}) => {
  const currentWeekStart = startOfWeekDateOnly(input.today);

  if (input.requestedWeek.length > 0 && isValidDateOnly(input.requestedWeek)) {
    return startOfWeekDateOnly(input.requestedWeek);
  }

  if (input.latestRecord === null) {
    return currentWeekStart;
  }

  const recentFloor = addDaysToDateOnly(input.today, -28);

  if (input.latestRecord.workDate >= recentFloor) {
    return startOfWeekDateOnly(input.latestRecord.workDate);
  }

  return currentWeekStart;
};

const groupRecordsByDate = (records: readonly TimeRecordRowView[]) => {
  const recordsByDate = new Map<string, TimeRecordRowView[]>();

  for (const record of records) {
    const bucket = recordsByDate.get(record.workDate) ?? [];

    bucket.push(record);
    recordsByDate.set(record.workDate, bucket);
  }

  return recordsByDate;
};

const buildTimeDays = (input: {
  dailyLimitMinutes: number;
  recordsByDate: ReadonlyMap<string, TimeRecordRowView[]>;
  scheduledWeekdays: readonly number[];
  today: string;
  weekStart: string;
}) => {
  const days: TimeDayView[] = [];

  for (let offset = 0; offset < 7; offset += 1) {
    const date = addDaysToDateOnly(input.weekStart, offset);
    const dayRecords = input.recordsByDate.get(date) ?? [];

    const totalRenderedMinutes = dayRecords.reduce(
      (total, record) => total + record.renderedMinutes,
      0
    );

    days.push({
      date,
      excessMinutes: Math.max(
        0,
        totalRenderedMinutes - input.dailyLimitMinutes
      ),
      isFuture: date > input.today,
      isToday: date === input.today,
      offSchedule: !input.scheduledWeekdays.includes(weekdayOfDateOnly(date)),
      records: dayRecords,
      totalRenderedMinutes,
    });
  }

  return days;
};

const resolveSelectedDate = (input: {
  days: readonly TimeDayView[];
  requestedDate: string;
  today: string;
  weekEnd: string;
  weekStart: string;
}) => {
  const requestedInWeek =
    input.requestedDate.length > 0 &&
    isValidDateOnly(input.requestedDate) &&
    input.requestedDate >= input.weekStart &&
    input.requestedDate <= input.weekEnd;

  if (requestedInWeek) {
    return input.requestedDate;
  }

  if (input.today >= input.weekStart && input.today <= input.weekEnd) {
    return input.today;
  }

  const firstRecordDay = input.days.find((day) => day.records.length > 0);

  return firstRecordDay === undefined ? input.weekStart : firstRecordDay.date;
};

export const readTimeWorkspace = Effect.fn("ojt-records.readTimeWorkspace")(
  function* readTimeWorkspace(input: {
    actor: Actor;
    date: string | null;
    week: string | null;
  }) {
    yield* authorize({
      action: "read",
      actor: input.actor,
      resource: "time_entry",
      targetType: "time_record",
    });
    const repository = yield* TimeRecordRepository;

    const context = yield* repository.readContext({
      actorId: input.actor.userId,
    });

    const today = manilaDateOnly(yield* DateTime.nowAsDate);

    if (context.placement === null) {
      const blocked: TimeWorkspaceBlocked = {
        blockedReason:
          "You do not have a placement yet. Time records open when your placement is active.",
        dailyLimitMinutes: context.dailyLimitMinutes,
        kind: "blocked",
        today,
      };

      return blocked;
    }

    const { placement } = context;

    const weekStart = resolveWeekStart({
      latestRecord: context.latestRecord,
      requestedWeek: input.week?.trim() ?? "",
      today,
    });

    const weekEnd = endOfWeekDateOnly(weekStart);

    const records = (yield* repository.listWeek({
      actorId: input.actor.userId,
      placementId: placement.id,
      weekEnd,
      weekStart,
    })).map((row) => withExcess(row, context.dailyLimitMinutes));

    const scheduledWeekdays = parseScheduleWeekdays(placement.schedule);
    const recordsByDate = groupRecordsByDate(records);

    const days = buildTimeDays({
      dailyLimitMinutes: context.dailyLimitMinutes,
      recordsByDate,
      scheduledWeekdays,
      today,
      weekStart,
    });

    const selectedDate = resolveSelectedDate({
      days,
      requestedDate: input.date?.trim() ?? "",
      today,
      weekEnd,
      weekStart,
    });

    const selectedRecords = recordsByDate.get(selectedDate) ?? [];
    const selectedRecord = selectedRecords[0] ?? null;
    const blockedReason = placementBlockedReason(placement.status);
    const officialStart = placement.officialStartDate;

    const weekNumber =
      officialStart === null
        ? null
        : weekNumberFor(dateOnlyToUtc(officialStart), dateOnlyToUtc(weekStart));

    const weekTotalMinutes = records.reduce(
      (total, record) => total + record.renderedMinutes,
      0
    );

    const weekApprovedMinutes = records
      .filter((record) => record.status === "approved")
      .reduce((total, record) => total + record.renderedMinutes, 0);

    const ready: TimeWorkspaceReady = {
      blockedReason,
      canEdit: blockedReason === null,
      dailyLimitMinutes: context.dailyLimitMinutes,
      days,
      kind: "ready",
      latestRecord: context.latestRecord,
      nextWeek: addDaysToDateOnly(weekStart, 7),
      placement,
      prevWeek: addDaysToDateOnly(weekStart, -7),
      scheduledWeekdays,
      selectedDate,
      selectedRecord,
      today,
      usualSchedule: parseScheduleTimeRange(placement.schedule),
      weekApprovedMinutes,
      weekEnd,
      weekNumber,
      weekStart,
      weekTotalMinutes,
    };

    return ready;
  }
);

export interface TimeSaveUseCaseInput {
  actor: Actor;
  breakMinutes?: number | null;
  endTime?: string | null;
  entryId?: string | null;
  excessExplanation?: string | null;
  intervals: readonly TimeIntervalInput[];
  mode: "intervals" | "simple";
  offScheduleExplanation?: string | null;
  startTime?: string | null;
  workDate: string;
}

export const saveTimeRecord = Effect.fn("ojt-records.saveTimeRecord")(
  function* saveTimeRecord(input: TimeSaveUseCaseInput) {
    const entryId =
      input.entryId === undefined ||
      input.entryId === null ||
      input.entryId.trim().length === 0
        ? null
        : input.entryId.trim();

    yield* authorize({
      action: entryId === null ? "create" : "update",
      actor: input.actor,
      resource: "time_entry",
      targetId: entryId,
      targetType: "time_record",
    });
    const repository = yield* TimeRecordRepository;

    const context = yield* repository.readContext({
      actorId: input.actor.userId,
    });

    if (context.placement === null) {
      return yield* ojtRecordsConflictError("time_placement_inactive");
    }

    const { placement } = context;
    const blockedReason = placementBlockedReason(placement.status);

    if (blockedReason !== null) {
      return yield* ojtRecordsConflictError(
        placementConflictReasonFor(placement.status)
      );
    }

    const now = yield* DateTime.nowAsDate;
    const today = manilaDateOnly(now);
    const parts = manilaDateTimeParts(now);

    const validation = validateTimeEntry({
      breakMinutes: input.breakMinutes ?? null,
      dailyLimitMinutes: context.dailyLimitMinutes,
      endTime: input.endTime ?? null,
      entryId,
      excessExplanation: input.excessExplanation ?? "",
      intervals: input.intervals,
      mode: input.mode,
      nowMinute: parts.minuteOfDay,
      officialCompletionDate: placement.officialCompletionDate,
      officialStartDate: placement.officialStartDate,
      offScheduleExplanation: input.offScheduleExplanation ?? "",
      schedule: placement.schedule,
      startTime: input.startTime ?? null,
      today,
      workDate: input.workDate,
    });

    if (validation.problems.length > 0) {
      return yield* ojtRecordsValidationError("time_record_invalid", {
        issues: validation.problems,
      });
    }

    return yield* inOjtRecordsTransaction(
      "save_time_record",
      Effect.gen(function* saveTimeRecordTransaction() {
        const outcome = yield* repository.saveRecord({
          actorId: input.actor.userId,
          dailyLimitMinutes: context.dailyLimitMinutes,
          days: validation.days,
          entryId,
          excessExplanation: (input.excessExplanation ?? "").trim(),
          offScheduleExplanation: (input.offScheduleExplanation ?? "").trim(),
          placementId: placement.id,
          workDate: input.workDate,
        });

        yield* recordOjtAudits(outcome.auditEvents, "save_time_record");

        return {
          created: outcome.created,
          previous: outcome.previous,
          records: outcome.records,
        };
      })
    );
  }
);

export const submitTimeRecord = Effect.fn("ojt-records.submitTimeRecord")(
  function* submitTimeRecord(input: { actor: Actor; slug: string }) {
    yield* authorize({
      action: "update",
      actor: input.actor,
      resource: "time_entry",
      targetId: input.slug,
      targetType: "time_record",
    });
    const repository = yield* TimeRecordRepository;

    return yield* inOjtRecordsTransaction(
      "submit_time_record",
      Effect.gen(function* submitTimeRecordTransaction() {
        const outcome = yield* repository.submitRecord({
          actorId: input.actor.userId,
          slug: input.slug,
        });

        yield* recordOjtAudits(outcome.auditEvents, "submit_time_record");

        return {
          slug: outcome.slug,
          status: outcome.status,
          submittedAt: outcome.submittedAt,
          workDate: outcome.workDate,
        };
      })
    );
  }
);

export const voidTimeRecord = Effect.fn("ojt-records.voidTimeRecord")(
  function* voidTimeRecord(input: { actor: Actor; slug: string }) {
    yield* authorize({
      action: "update",
      actor: input.actor,
      resource: "time_entry",
      targetId: input.slug,
      targetType: "time_record",
    });
    const repository = yield* TimeRecordRepository;

    return yield* inOjtRecordsTransaction(
      "discard_time_record",
      Effect.gen(function* voidTimeRecordTransaction() {
        const outcome = yield* repository.voidRecord({
          actorId: input.actor.userId,
          slug: input.slug,
        });

        yield* recordOjtAudits(outcome.auditEvents, "discard_time_record");

        return {
          slug: outcome.slug,
          status: outcome.status,
          submittedAt: outcome.submittedAt,
          workDate: outcome.workDate,
        };
      })
    );
  }
);
