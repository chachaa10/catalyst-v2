import type { Actor } from "@catalyst-v2/core/identity";
import {
  formatClockTime,
  isValidDateOnly,
  readTimeWorkspace,
  saveTimeRecord,
  startOfWeekDateOnly,
  submitTimeRecord,
  timeEntrySchema,
  timeRecordActionSchema,
  voidTimeRecord,
} from "@catalyst-v2/core/ojt-records";
import type {
  SavedTimeRecordView,
  TimeEntryPayload,
  TimeSaveResult,
  TimeWorkspaceView,
} from "@catalyst-v2/core/ojt-records";
import { Schema } from "effect";

import {
  formatStudentDate,
  formatStudentDateTime,
} from "#lib/features/student/format.ts";
import { runServerEffect } from "#lib/server/effect-result.server.ts";
import { diagnose } from "#lib/server/error-message.server.ts";

import {
  failureOf,
  rawTextOf,
  rawTextsOf,
  trimmedTextOf,
} from "./form.server.ts";

export type TimePageRead =
  | { readonly kind: "error"; readonly message: string }
  | TimeWorkspaceView;

export interface TimeSaveConsequence {
  readonly changes: string[];
  readonly entryId: string | null;
  readonly records: SavedTimeRecordView[];
  readonly text: string;
  readonly title: string;
  readonly workDate: string;
}

export interface TimeSubmitConsequence {
  readonly slug: string;
  readonly status: string;
  readonly text: string;
  readonly title: string;
  readonly workDate: string;
}

export interface TimeVoidSuccess {
  readonly dateLabel: string;
  readonly redirectTo: string;
  readonly slug: string;
  readonly workDate: string;
}

interface Failure {
  readonly error: string;
  readonly fieldErrors?: Record<string, string>;
  readonly intent: string;
}

export type TimeOutcome<T> =
  | { readonly ok: true; readonly value: T }
  | { readonly failure: Failure; readonly ok: false; readonly status: number };

const entryLabels = {
  breakMinutes: "break minutes",
  endTime: "end time",
  entryId: "time record",
  excessExplanation: "excess time explanation",
  intervals: "work intervals",
  mode: "entry type",
  offScheduleExplanation: "off-schedule explanation",
  startTime: "start time",
  workDate: "work date",
} satisfies Record<string, string>;

const timeLabel = (workDate: string) => formatStudentDate(workDate);

const recordSummary = (record: SavedTimeRecordView) =>
  `${timeLabel(record.workDate)} ${record.timeIn}–${record.timeOut}, break ${record.breakMinutes} min, net ${record.renderedMinutes} min`;

const consequenceNotes = (records: readonly SavedTimeRecordView[]) => {
  const notes: string[] = [];

  for (const record of records) {
    if (record.excessMinutes > 0) {
      notes.push(
        `${record.excessMinutes} min of excess time on ${timeLabel(record.workDate)} is withheld until your adviser authorizes it.`
      );
    }

    if (record.offSchedule) {
      notes.push(
        `${timeLabel(record.workDate)} is outside your approved schedule and is flagged for adviser review.`
      );
    }
  }

  return notes;
};

const decodeIntervals = (formData: FormData) => {
  const starts = rawTextsOf(formData, "intervalStart");
  const ends = rawTextsOf(formData, "intervalEnd");
  const count = Math.max(starts.length, ends.length);
  const intervals: { end: string; start: string }[] = [];

  for (let index = 0; index < count; index += 1) {
    intervals.push({
      end: (ends[index] ?? "").trim(),
      start: (starts[index] ?? "").trim(),
    });
  }

  return intervals;
};

const timeEntryRawFromForm = (formData: FormData) => {
  const modeRaw = trimmedTextOf(formData, "mode");
  const entryId = trimmedTextOf(formData, "entryId");
  const breakRaw = trimmedTextOf(formData, "breakMinutes");
  const breakMinutes = breakRaw.length === 0 ? "0" : breakRaw;

  return {
    excessExplanation: rawTextOf(formData, "excessExplanation"),
    mode: modeRaw,
    offScheduleExplanation: rawTextOf(formData, "offScheduleExplanation"),
    workDate: trimmedTextOf(formData, "workDate"),
    ...(entryId.length > 0 ? { entryId } : undefined),
    ...(modeRaw === "simple"
      ? {
          startTime: trimmedTextOf(formData, "startTime"),
          endTime: trimmedTextOf(formData, "endTime"),
          breakMinutes,
          intervals: [],
        }
      : undefined),
    ...(modeRaw === "intervals"
      ? { intervals: decodeIntervals(formData) }
      : undefined),
  };
};

const saveTimeRecordArgs = (input: {
  actor: Actor;
  decoded: TimeEntryPayload;
}) => {
  const decodedEntryId = input.decoded.entryId?.trim() ?? "";

  return {
    actor: input.actor,
    breakMinutes: input.decoded.breakMinutes ?? null,
    endTime: input.decoded.endTime ?? null,
    ...(decodedEntryId.length > 0 ? { entryId: decodedEntryId } : undefined),
    excessExplanation: input.decoded.excessExplanation ?? "",
    intervals: input.decoded.intervals,
    mode: input.decoded.mode,
    offScheduleExplanation: input.decoded.offScheduleExplanation ?? "",
    startTime: input.decoded.startTime ?? null,
    workDate: input.decoded.workDate,
  };
};

const createdTimeTitle = (records: readonly SavedTimeRecordView[]) => {
  if (records.length > 1) {
    return "Draft saved as two records";
  }

  return "Draft saved";
};

const createdTimeSummary = (
  records: readonly SavedTimeRecordView[],
  first: SavedTimeRecordView | undefined,
  workDate: string
) => {
  if (records.length > 1) {
    return `Saved ${records.length} draft records: ${records.map(recordSummary).join(" and ")}.`;
  }

  if (first === undefined) {
    return `Draft saved for ${timeLabel(workDate)}.`;
  }

  return `Draft saved for ${recordSummary(first)}.`;
};

const timeRecordChanges = (
  previous: TimeSaveResult["previous"],
  first: SavedTimeRecordView | undefined
) => {
  if (first === undefined || previous === null) {
    return [];
  }

  const changes: string[] = [];

  if (previous.timeIn !== first.timeIn) {
    changes.push(`Start time: ${previous.timeIn} → ${first.timeIn}`);
  }

  if (previous.timeOut !== first.timeOut) {
    changes.push(`End time: ${previous.timeOut} → ${first.timeOut}`);
  }

  if (previous.breakMinutes !== first.breakMinutes) {
    changes.push(
      `Break minutes: ${previous.breakMinutes} → ${first.breakMinutes}`
    );
  }

  if (previous.renderedMinutes !== first.renderedMinutes) {
    changes.push(
      `Rendered minutes: ${previous.renderedMinutes} → ${first.renderedMinutes}`
    );
  }

  return changes;
};

export const readTimePage = async (input: {
  actor: Actor;
  date: string | null;
  week: string | null;
}) => {
  const result = await runServerEffect(
    readTimeWorkspace({
      actor: input.actor,
      date: input.date,
      week: input.week,
    })
  );

  if (!result.ok) {
    return {
      kind: "error",
      message: diagnose(result.error).message,
    } satisfies TimePageRead;
  }

  return result.value satisfies TimePageRead;
};

export const saveTimeFromForm = async (input: {
  actor: Actor;
  formData: FormData;
}) => {
  const raw = timeEntryRawFromForm(input.formData);

  const decoded = await runServerEffect(
    Schema.decodeUnknownEffect(timeEntrySchema, { errors: "all" })(raw)
  );

  if (!decoded.ok) {
    return {
      ...failureOf(decoded.error, "save", entryLabels),
      ok: false,
    } satisfies TimeOutcome<TimeSaveConsequence>;
  }

  const result = await runServerEffect(
    saveTimeRecord(
      saveTimeRecordArgs({ actor: input.actor, decoded: decoded.value })
    )
  );

  if (!result.ok) {
    return {
      ...failureOf(result.error, "save"),
      ok: false,
    } satisfies TimeOutcome<TimeSaveConsequence>;
  }

  const { created, previous, records } = result.value;
  const [first] = records;
  const workDate = first?.workDate ?? decoded.value.workDate;
  const notes = consequenceNotes(records);

  if (created) {
    const value: TimeSaveConsequence = {
      changes: notes,
      entryId: first?.slug ?? null,
      records,
      text: createdTimeSummary(records, first, workDate),
      title: createdTimeTitle(records),
      workDate,
    };

    return { ok: true, value } satisfies TimeOutcome<TimeSaveConsequence>;
  }

  const changes = timeRecordChanges(previous, first);
  const unchanged = changes.length === 0;
  const allChanges = [...changes, ...notes];

  const text = unchanged
    ? `No time values changed. The record for ${timeLabel(workDate)} stays at ${first?.renderedMinutes ?? 0} net minutes.`
    : `Time record for ${timeLabel(workDate)} updated.`;

  const value: TimeSaveConsequence = {
    changes: allChanges,
    entryId: first?.slug ?? null,
    records,
    text,
    title: unchanged ? "No changes" : "Time record updated",
    workDate,
  };

  return { ok: true, value } satisfies TimeOutcome<TimeSaveConsequence>;
};

export const submitTimeFromForm = async (input: {
  actor: Actor;
  formData: FormData;
}) => {
  const raw = {
    slug: trimmedTextOf(input.formData, "slug"),
  };

  const decoded = await runServerEffect(
    Schema.decodeEffect(timeRecordActionSchema, { errors: "all" })(raw)
  );

  if (!decoded.ok) {
    return {
      ...failureOf(decoded.error, "submit", entryLabels),
      ok: false,
    } satisfies TimeOutcome<TimeSubmitConsequence>;
  }

  const result = await runServerEffect(
    submitTimeRecord({ actor: input.actor, slug: decoded.value.slug })
  );

  if (!result.ok) {
    return {
      ...failureOf(result.error, "submit"),
      ok: false,
    } satisfies TimeOutcome<TimeSubmitConsequence>;
  }

  const dateLabel = timeLabel(result.value.workDate);

  const submittedLabel =
    result.value.submittedAt === null
      ? ""
      : ` Submitted at ${formatStudentDateTime(result.value.submittedAt)}.`;

  const value: TimeSubmitConsequence = {
    slug: result.value.slug,
    status: result.value.status,
    text: `Time record for ${dateLabel} is now submitted and waiting for adviser review.${submittedLabel} The record is locked while your adviser reviews it.`,
    title: "Submitted for adviser review",
    workDate: result.value.workDate,
  };

  return { ok: true, value } satisfies TimeOutcome<TimeSubmitConsequence>;
};

export const voidTimeFromForm = async (input: {
  actor: Actor;
  formData: FormData;
}) => {
  const raw = {
    date: trimmedTextOf(input.formData, "date"),
    slug: trimmedTextOf(input.formData, "slug"),
    week: trimmedTextOf(input.formData, "week"),
  };

  const decoded = await runServerEffect(
    Schema.decodeEffect(timeRecordActionSchema, { errors: "all" })(raw)
  );

  if (!decoded.ok) {
    return {
      ...failureOf(decoded.error, "void", entryLabels),
      ok: false,
    } satisfies TimeOutcome<TimeVoidSuccess>;
  }

  const result = await runServerEffect(
    voidTimeRecord({ actor: input.actor, slug: decoded.value.slug })
  );

  if (!result.ok) {
    return {
      ...failureOf(result.error, "void"),
      ok: false,
    } satisfies TimeOutcome<TimeVoidSuccess>;
  }

  const requestedWeek = decoded.value.week ?? "";

  const weekStart =
    isValidDateOnly(requestedWeek) && requestedWeek.length > 0
      ? startOfWeekDateOnly(requestedWeek)
      : startOfWeekDateOnly(result.value.workDate);

  const redirectTo = `/student/time-records?week=${weekStart}&date=${result.value.workDate}`;

  const value: TimeVoidSuccess = {
    dateLabel: timeLabel(result.value.workDate),
    redirectTo,
    slug: result.value.slug,
    workDate: result.value.workDate,
  };

  return { ok: true, value } satisfies TimeOutcome<TimeVoidSuccess>;
};

export const timeDisplayClock = (minutes: number) => formatClockTime(minutes);
