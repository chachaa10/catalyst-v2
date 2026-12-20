import {
  addDaysToDateOnly,
  isValidDateOnly,
  weekdayOfDateOnly,
} from "./time-calendar";

export const timeRecordStatuses = [
  "draft",
  "submitted",
  "approved",
  "needs_revision",
  "rejected",
  "voided",
] as const;

export type TimeRecordStatus = (typeof timeRecordStatuses)[number];

export const editableTimeRecordStatuses = ["draft", "needs_revision"] as const;

export const maxTimeIntervals = 6;
export const defaultDailyLimitMinutes = 480;
export const explanationMaxLength = 1000;

export type TimeField =
  | "breakMinutes"
  | "endTime"
  | "excessExplanation"
  | "intervals"
  | "offScheduleExplanation"
  | "startTime"
  | "workDate";

export type TimeFieldProblemReason =
  | "future_date_invalid"
  | "time_after_completion"
  | "time_before_start"
  | "time_break_negative"
  | "time_break_too_large"
  | "time_end_after_start"
  | "time_end_invalid"
  | "time_excess_explanation"
  | "time_future_overnight"
  | "time_interval_end_invalid"
  | "time_interval_order"
  | "time_interval_start_invalid"
  | "time_interval_unfinished"
  | "time_intervals_limit"
  | "time_intervals_overlap"
  | "time_intervals_required"
  | "time_midnight_multiple"
  | "time_midnight_not_last"
  | "time_off_schedule_explanation"
  | "time_overnight_edit"
  | "time_start_invalid"
  | "time_work_date_invalid";

export interface TimeFieldProblem {
  field: TimeField;
  params?: Readonly<Record<string, number | string>>;
  reason: TimeFieldProblemReason;
}

export interface TimeIntervalInput {
  end: string;
  start: string;
}

export interface ParsedInterval {
  endMinute: number;
  startMinute: number;
}

export interface DayComputation {
  breakMinutes: number;
  date: string;
  dayOffset: number;
  endMinute: number;
  excessMinutes: number;
  offSchedule: boolean;
  renderedMinutes: number;
  startMinute: number;
  timeInMinutes: number;
  timeOutMinutes: number;
}

export const isEditableTimeRecordStatus = (status: string) =>
  editableTimeRecordStatuses.some((candidate) => candidate === status);

export const timeRecordLockedMessage = (status: string) => {
  if (status === "submitted") {
    return "This record is waiting for adviser review. It is locked while your adviser reviews it.";
  }

  if (status === "approved") {
    return "Your adviser approved this record. Approved records are locked. Ask your adviser for an authorized correction if a change is needed.";
  }

  if (status === "rejected") {
    return "Your adviser rejected this record. Ask your adviser before adding another record for this date.";
  }

  if (status === "voided") {
    return "This record was discarded. It cannot be edited or submitted.";
  }

  return null;
};

export const parseClockToMinutes = (value: string) => {
  const match = /^(?<hours>\d{1,2}):(?<minutes>\d{2})(?::\d{2})?$/u.exec(
    value.trim()
  );

  if (match === null) {
    return null;
  }

  const hours = Number(match.groups?.["hours"] ?? "");
  const minutes = Number(match.groups?.["minutes"] ?? "");

  if (
    !Number.isInteger(hours) ||
    !Number.isInteger(minutes) ||
    hours < 0 ||
    hours > 23 ||
    minutes < 0 ||
    minutes > 59
  ) {
    return null;
  }

  return hours * 60 + minutes;
};

export const formatClockTime = (minutes: number) => {
  const normalized = ((Math.round(minutes) % 1440) + 1440) % 1440;
  const hours = Math.floor(normalized / 60);
  const rest = normalized % 60;

  return `${String(hours).padStart(2, "0")}:${String(rest).padStart(2, "0")}`;
};

export const minutesOfUtcDate = (date: Date) =>
  date.getUTCHours() * 60 + date.getUTCMinutes();

const weekdayAliases = new Map<string, number>([
  ["fri", 5],
  ["friday", 5],
  ["mon", 1],
  ["monday", 1],
  ["sat", 6],
  ["saturday", 6],
  ["sun", 0],
  ["sunday", 0],
  ["thu", 4],
  ["thur", 4],
  ["thurs", 4],
  ["thursday", 4],
  ["tue", 2],
  ["tues", 2],
  ["tuesday", 2],
  ["wed", 3],
  ["wednesday", 3],
]);

const weekdayToken =
  "mondays?|mon|monday|tuesdays?|tues|tuesday|wednesdays?|wed|wednesday|thursdays?|thurs|thur|thu|thursday|fridays?|fri|friday|saturdays?|sat|saturday|sundays?|sun|sunday";

const weekdayPattern =
  /\b(?<weekday>sundays?|saturdays?|tuesdays?|tues|tuesday|wednesdays?|wed|wednesday|thursdays?|thurs|thur|thu|thursday|fridays?|fri|friday|mondays?|mon|monday|sundays?|sun|sunday)\b/gu;

const weekdayOfToken = (token: string) => {
  const normalized = token.toLowerCase().replace(/s$/u, "");

  return (
    weekdayAliases.get(normalized) ?? weekdayAliases.get(token.toLowerCase())
  );
};

const addWeekdayRange = (days: Set<number>, start: number, end: number) => {
  if (start <= end) {
    for (let day = start; day <= end; day += 1) {
      days.add(day);
    }

    return;
  }

  for (let day = start; day <= 6; day += 1) {
    days.add(day);
  }

  for (let day = 0; day <= end; day += 1) {
    days.add(day);
  }
};

export const parseScheduleWeekdays = (schedule: string | null | undefined) => {
  const text = (schedule ?? "").toLowerCase();
  const days = new Set<number>();

  const rangePattern = new RegExp(
    `(?<start>${weekdayToken})s?\\s*(?:to|through|-|–)\\s*(?<end>${weekdayToken})s?`,
    "gu"
  );

  for (const match of text.matchAll(rangePattern)) {
    const start = weekdayOfToken(match.groups?.["start"] ?? "");
    const end = weekdayOfToken(match.groups?.["end"] ?? "");

    if (start === undefined || end === undefined) {
      continue;
    }

    addWeekdayRange(days, start, end);
  }

  for (const match of text.matchAll(weekdayPattern)) {
    const day = weekdayOfToken(match.groups?.["weekday"] ?? "");

    if (day !== undefined) {
      days.add(day);
    }
  }

  if (days.size === 0) {
    return [1, 2, 3, 4, 5];
  }

  return [...days].toSorted((left, right) => left - right);
};

export const parseScheduleTimeRange = (schedule: string | null | undefined) => {
  const match =
    /(?<start>\d{1,2}:\d{2})\s*(?:-|–|to)\s*(?<end>\d{1,2}:\d{2})/iu.exec(
      schedule ?? ""
    );

  if (match === null) {
    return null;
  }

  const start = parseClockToMinutes(match.groups?.["start"] ?? "");
  const end = parseClockToMinutes(match.groups?.["end"] ?? "");

  if (start === null || end === null) {
    return null;
  }

  return {
    endTime: formatClockTime(end),
    startTime: formatClockTime(start),
  };
};

interface ParsedIntervals {
  explicitBreakMinutes: number;
  intervals: ParsedInterval[];
  problems: TimeFieldProblem[];
}

const intervalResult = (
  explicitBreakMinutes: number,
  intervals: ParsedInterval[],
  problems: TimeFieldProblem[]
) =>
  ({
    explicitBreakMinutes,
    intervals,
    problems,
  }) satisfies ParsedIntervals;

const appendIntervalProblems = (
  interval: TimeIntervalInput,
  index: number,
  problems: TimeFieldProblem[],
  intervals: ParsedInterval[]
) => {
  const label = `Interval ${index + 1}`;
  const start = parseClockToMinutes(interval.start);
  const end = parseClockToMinutes(interval.end);

  if (start === null) {
    problems.push({
      field: "intervals",
      params: { label },
      reason: "time_interval_start_invalid",
    });
  }

  if (end === null) {
    problems.push({
      field: "intervals",
      params: { label },
      reason: "time_interval_end_invalid",
    });
  }

  if (start === null || end === null) {
    return;
  }

  if (start === end) {
    problems.push({
      field: "intervals",
      params: { label },
      reason: "time_interval_order",
    });

    return;
  }

  intervals.push({
    endMinute: end < start ? end + 1440 : end,
    startMinute: start,
  });
};

const appendMidnightProblems = (
  sorted: readonly ParsedInterval[],
  problems: TimeFieldProblem[]
) => {
  const crossing = sorted.filter((interval) => interval.endMinute > 1440);

  if (crossing.length > 1) {
    problems.push({ field: "intervals", reason: "time_midnight_multiple" });
  }

  const crossingIndex = sorted.findIndex(
    (interval) => interval.endMinute > 1440
  );

  if (crossingIndex === -1 || crossingIndex === sorted.length - 1) {
    return;
  }

  if (crossing.length === 1) {
    problems.push({ field: "intervals", reason: "time_midnight_not_last" });
  }
};

const appendOverlapProblem = (
  sorted: readonly ParsedInterval[],
  problems: TimeFieldProblem[]
) => {
  for (let index = 1; index < sorted.length; index += 1) {
    const previous = sorted[index - 1];
    const current = sorted[index];

    if (previous === undefined || current === undefined) {
      continue;
    }

    if (current.startMinute >= previous.endMinute) {
      continue;
    }

    problems.push({
      field: "intervals",
      params: { interval: index + 1 },
      reason: "time_intervals_overlap",
    });

    break;
  }
};

const parseSimpleIntervals = (input: {
  breakMinutes?: number | null;
  endTime?: string | null;
  startTime?: string | null;
}) => {
  const problems: TimeFieldProblem[] = [];
  const intervals: ParsedInterval[] = [];
  const start = parseClockToMinutes(input.startTime ?? "");
  const end = parseClockToMinutes(input.endTime ?? "");

  if (start === null) {
    problems.push({ field: "startTime", reason: "time_start_invalid" });
  }

  if (end === null) {
    problems.push({ field: "endTime", reason: "time_end_invalid" });
  }

  if (start === null || end === null) {
    return intervalResult(0, intervals, problems);
  }

  if (start === end) {
    problems.push({
      field: "endTime",
      reason: "time_end_after_start",
    });

    return intervalResult(0, intervals, problems);
  }

  const endMinute = end < start ? end + 1440 : end;
  const duration = endMinute - start;
  const breakMinutes = input.breakMinutes ?? 0;

  if (breakMinutes < 0) {
    problems.push({
      field: "breakMinutes",
      reason: "time_break_negative",
    });

    return intervalResult(0, intervals, problems);
  }

  if (breakMinutes >= duration) {
    problems.push({
      field: "breakMinutes",
      reason: "time_break_too_large",
    });

    return intervalResult(0, intervals, problems);
  }

  intervals.push({ endMinute, startMinute: start });

  return intervalResult(breakMinutes, intervals, problems);
};

const parseIntervals = (input: {
  breakMinutes?: number | null;
  endTime?: string | null;
  intervals: readonly TimeIntervalInput[];
  mode: "intervals" | "simple";
  startTime?: string | null;
}) => {
  if (input.mode === "simple") {
    return parseSimpleIntervals(input);
  }

  const problems: TimeFieldProblem[] = [];
  const intervals: ParsedInterval[] = [];

  if (input.intervals.length === 0) {
    problems.push({ field: "intervals", reason: "time_intervals_required" });

    return intervalResult(0, intervals, problems);
  }

  if (input.intervals.length > maxTimeIntervals) {
    problems.push({
      field: "intervals",
      params: { max: maxTimeIntervals },
      reason: "time_intervals_limit",
    });
  }

  for (const [index, interval] of input.intervals.entries()) {
    appendIntervalProblems(interval, index, problems, intervals);
  }

  if (problems.length > 0) {
    return intervalResult(0, intervals, problems);
  }

  const sorted = [...intervals].toSorted(
    (left, right) => left.startMinute - right.startMinute
  );

  appendMidnightProblems(sorted, problems);
  appendOverlapProblem(sorted, problems);

  return intervalResult(0, sorted, problems);
};

const splitIntervals = (intervals: readonly ParsedInterval[]) => {
  const segments: {
    dayOffset: number;
    endMinute: number;
    startMinute: number;
  }[] = [];

  for (const interval of intervals) {
    if (interval.endMinute <= 1440) {
      segments.push({
        dayOffset: 0,
        endMinute: interval.endMinute,
        startMinute: interval.startMinute,
      });
    } else {
      segments.push(
        {
          dayOffset: 0,
          endMinute: 1440,
          startMinute: interval.startMinute,
        },
        {
          dayOffset: 1,
          endMinute: interval.endMinute - 1440,
          startMinute: 0,
        }
      );
    }
  }

  return segments;
};

export const computeTimeDays = (input: {
  explicitBreakMinutes: number;
  intervals: readonly ParsedInterval[];
  scheduledWeekdays: readonly number[];
  workDate: string;
}) => {
  const segments = splitIntervals(input.intervals);

  const offsets = [
    ...new Set(segments.map((segment) => segment.dayOffset)),
  ].toSorted((left, right) => left - right);

  let remainingBreak = input.explicitBreakMinutes;
  const days: DayComputation[] = [];

  for (const offset of offsets) {
    const daySegments = segments.filter(
      (segment) => segment.dayOffset === offset
    );

    const starts = daySegments.map((segment) => segment.startMinute);
    const ends = daySegments.map((segment) => segment.endMinute);
    const startMinute = Math.min(...starts);
    const endMinute = Math.max(...ends);

    const workMinutes = daySegments.reduce(
      (total, segment) => total + (segment.endMinute - segment.startMinute),
      0
    );

    const gaps = Math.max(0, endMinute - startMinute - workMinutes);
    const allocatedBreak = Math.min(remainingBreak, workMinutes);

    remainingBreak -= allocatedBreak;

    const renderedMinutes = Math.max(0, workMinutes - allocatedBreak);
    const date = addDaysToDateOnly(input.workDate, offset);

    const offSchedule = !input.scheduledWeekdays.includes(
      weekdayOfDateOnly(date)
    );

    days.push({
      breakMinutes: gaps + allocatedBreak,
      date,
      dayOffset: offset,
      endMinute,
      excessMinutes: 0,
      offSchedule,
      renderedMinutes,
      startMinute,
      timeInMinutes: startMinute,
      timeOutMinutes: endMinute,
    });
  }

  return days;
};

export interface TimeValidationInput {
  breakMinutes?: number | null;
  dailyLimitMinutes: number;
  endTime?: string | null;
  entryId: string | null;
  excessExplanation: string;
  intervals: readonly TimeIntervalInput[];
  mode: "intervals" | "simple";
  nowMinute: number;
  officialCompletionDate: string | null;
  officialStartDate: string | null;
  offScheduleExplanation: string;
  schedule: string | null;
  startTime?: string | null;
  today: string;
  workDate: string;
}

export interface TimeValidationResult {
  days: DayComputation[];
  problems: TimeFieldProblem[];
}

const dayTimingProblems = (
  input: TimeValidationInput,
  day: DayComputation,
  dayCount: number
) => {
  const problems: TimeFieldProblem[] = [];

  if (input.officialStartDate !== null && day.date < input.officialStartDate) {
    problems.push({
      field: "workDate",
      params: { date: input.officialStartDate },
      reason: "time_before_start",
    });
  }

  if (
    input.officialCompletionDate !== null &&
    day.date > input.officialCompletionDate
  ) {
    problems.push({
      field: "workDate",
      params: { date: input.officialCompletionDate },
      reason: "time_after_completion",
    });
  }

  if (day.date > input.today) {
    problems.push({
      field: "workDate",
      reason: dayCount > 1 ? "time_future_overnight" : "future_date_invalid",
    });
  }

  if (day.date === input.today && day.endMinute > input.nowMinute) {
    problems.push({
      field: input.mode === "simple" ? "endTime" : "intervals",
      reason: "time_interval_unfinished",
    });
  }

  return problems;
};

export const validateTimeEntry = (input: TimeValidationInput) => {
  const problems: TimeFieldProblem[] = [];

  if (!isValidDateOnly(input.workDate)) {
    return {
      days: [],
      problems: [{ field: "workDate", reason: "time_work_date_invalid" }],
    } satisfies TimeValidationResult;
  }

  if (input.workDate > input.today) {
    problems.push({ field: "workDate", reason: "future_date_invalid" });
  }

  const parsed = parseIntervals({
    breakMinutes: input.breakMinutes ?? null,
    endTime: input.endTime ?? null,
    intervals: input.intervals,
    mode: input.mode,
    startTime: input.startTime ?? null,
  });

  problems.push(...parsed.problems);

  if (problems.length > 0) {
    return { days: [], problems } satisfies TimeValidationResult;
  }

  const totalWork = parsed.intervals.reduce(
    (total, interval) => total + (interval.endMinute - interval.startMinute),
    0
  );

  if (parsed.explicitBreakMinutes >= totalWork) {
    problems.push({
      field: "breakMinutes",
      reason: "time_break_too_large",
    });

    return { days: [], problems } satisfies TimeValidationResult;
  }

  const scheduledWeekdays = parseScheduleWeekdays(input.schedule);

  const days = computeTimeDays({
    explicitBreakMinutes: parsed.explicitBreakMinutes,
    intervals: parsed.intervals,
    scheduledWeekdays,
    workDate: input.workDate,
  }).map((day) => ({
    ...day,
    excessMinutes: Math.max(0, day.renderedMinutes - input.dailyLimitMinutes),
  }));

  if (input.entryId !== null && days.length > 1) {
    problems.push({
      field: input.mode === "simple" ? "endTime" : "intervals",
      reason: "time_overnight_edit",
    });
  }

  for (const day of days) {
    problems.push(...dayTimingProblems(input, day, days.length));
  }

  if (
    days.some((day) => day.offSchedule) &&
    input.offScheduleExplanation.trim().length === 0
  ) {
    problems.push({
      field: "offScheduleExplanation",
      reason: "time_off_schedule_explanation",
    });
  }

  if (
    days.some((day) => day.excessMinutes > 0) &&
    input.excessExplanation.trim().length === 0
  ) {
    problems.push({
      field: "excessExplanation",
      params: { dailyLimitMinutes: input.dailyLimitMinutes },
      reason: "time_excess_explanation",
    });
  }

  return { days, problems } satisfies TimeValidationResult;
};

export type DailyLimitSetting =
  | { readonly kind: "missing" }
  | { readonly kind: "number"; readonly minutes: number }
  | { readonly kind: "object"; readonly minutes: number }
  | { readonly kind: "text"; readonly text: string };

export const parseDailyLimitValue = (value: DailyLimitSetting) => {
  if (value.kind === "number") {
    return Number.isInteger(value.minutes) && value.minutes > 0
      ? value.minutes
      : defaultDailyLimitMinutes;
  }

  if (value.kind === "object") {
    return Number.isInteger(value.minutes) && value.minutes > 0
      ? value.minutes
      : defaultDailyLimitMinutes;
  }

  if (value.kind === "text" && /^\d+$/u.test(value.text)) {
    const parsed = Number(value.text);

    return parsed > 0 ? parsed : defaultDailyLimitMinutes;
  }

  return defaultDailyLimitMinutes;
};
