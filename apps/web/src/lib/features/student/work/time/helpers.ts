const dateOnlyPattern = /^\d{4}-\d{2}-\d{2}$/u;

const weekdayNames = [
  "Sunday",
  "Monday",
  "Tuesday",
  "Wednesday",
  "Thursday",
  "Friday",
  "Saturday",
] as const;

const monthNames = [
  "January",
  "February",
  "March",
  "April",
  "May",
  "June",
  "July",
  "August",
  "September",
  "October",
  "November",
  "December",
] as const;

const shortMonthNames = [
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

const shortWeekdayNames = [
  "Sun",
  "Mon",
  "Tue",
  "Wed",
  "Thu",
  "Fri",
  "Sat",
] as const;

export const parseDateOnly = (value: string) => {
  if (!dateOnlyPattern.test(value)) {
    return null;
  }

  const [year = 1970, month = 1, day = 1] = value.split("-").map(Number);
  const date = new Date(Date.UTC(year, month - 1, day));

  if (
    date.getUTCFullYear() !== year ||
    date.getUTCMonth() !== month - 1 ||
    date.getUTCDate() !== day
  ) {
    return null;
  }

  return date;
};

export const weekdayOfDate = (value: string) =>
  parseDateOnly(value)?.getUTCDay() ?? 1;

export const formatShortDay = (value: string) => {
  const date = parseDateOnly(value);

  if (date === null) {
    return value;
  }

  return `${shortWeekdayNames[date.getUTCDay()] ?? ""}, ${shortMonthNames[date.getUTCMonth()] ?? ""} ${date.getUTCDate()}`;
};

export const formatDateLong = (value: string) => {
  const date = parseDateOnly(value);

  if (date === null) {
    return value;
  }

  return `${weekdayNames[date.getUTCDay()] ?? ""}, ${monthNames[date.getUTCMonth()] ?? ""} ${date.getUTCDate()}, ${date.getUTCFullYear()}`;
};

export const formatWeekRange = (weekStart: string, weekEnd: string) => {
  const start = parseDateOnly(weekStart);
  const end = parseDateOnly(weekEnd);

  if (start === null || end === null) {
    return `${weekStart} – ${weekEnd}`;
  }

  const startLabel = `${shortMonthNames[start.getUTCMonth()] ?? ""} ${start.getUTCDate()}`;
  const endLabel = `${shortMonthNames[end.getUTCMonth()] ?? ""} ${end.getUTCDate()}, ${end.getUTCFullYear()}`;

  return `${startLabel} – ${endLabel}`;
};

export const formatMinutes = (minutes: number | null | undefined) => {
  if (minutes === null || minutes === undefined || !Number.isFinite(minutes)) {
    return "Not recorded";
  }

  const whole = Math.max(0, Math.round(minutes));
  const hours = Math.floor(whole / 60);
  const rest = whole % 60;

  if (hours === 0) {
    return `${rest} min`;
  }

  if (rest === 0) {
    return `${hours} h`;
  }

  return `${hours} h ${rest} min`;
};

export const timeHref = (week: string, date: string | null = null) =>
  date === null
    ? `/student/time-records?week=${week}`
    : `/student/time-records?week=${week}&date=${date}`;

export const statusLabel = (status: string) => {
  if (status === "approved") {
    return "Approved";
  }

  if (status === "draft") {
    return "Draft";
  }

  if (status === "needs_revision") {
    return "Needs revision";
  }

  if (status === "rejected") {
    return "Rejected";
  }

  if (status === "submitted") {
    return "Submitted";
  }

  if (status === "voided") {
    return "Voided";
  }

  return status;
};

export type TimeStatusTone =
  | "active"
  | "attention"
  | "danger"
  | "neutral"
  | "success"
  | "warning";

export const statusTone = (status: string) => {
  if (status === "approved") {
    return "success";
  }

  if (status === "submitted") {
    return "active";
  }

  if (status === "needs_revision") {
    return "warning";
  }

  if (status === "rejected") {
    return "danger";
  }

  return "neutral";
};

export const lockedMessage = (status: string) => {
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

export const isEditableStatus = (status: string) =>
  status === "draft" || status === "needs_revision";

export const parseClock = (value: string) => {
  const match = /^(?<hours>\d{1,2}):(?<minutes>\d{2})(?::\d{2})?$/u.exec(
    value.trim()
  );

  if (match === null) {
    return null;
  }

  const hours = Number(match.groups?.["hours"] ?? "");
  const minutes = Number(match.groups?.["minutes"] ?? "");

  if (hours < 0 || hours > 23 || minutes < 0 || minutes > 59) {
    return null;
  }

  return hours * 60 + minutes;
};

export const addDaysDateOnly = (value: string, days: number) => {
  const date = parseDateOnly(value);

  if (date === null) {
    return value;
  }

  const next = new Date(date.getTime() + days * 86_400_000);
  const month = String(next.getUTCMonth() + 1).padStart(2, "0");
  const day = String(next.getUTCDate()).padStart(2, "0");

  return `${next.getUTCFullYear()}-${month}-${day}`;
};

export interface TimePreviewDay {
  date: string;
  dayOffset: number;
  excessMinutes: number;
  offSchedule: boolean;
  renderedMinutes: number;
}

export interface TimePreview {
  days: TimePreviewDay[];
  error: string | null;
  totalMinutes: number;
}

interface PreviewInterval {
  endMinute: number;
  startMinute: number;
}

const splitPreview = (intervals: readonly PreviewInterval[]) => {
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

const parseSimpleRange = (input: {
  breakMinutes: string | number;
  endTime: string;
  startTime: string;
}) => {
  const start = parseClock(input.startTime);
  const end = parseClock(input.endTime);

  if (start === null || end === null) {
    return { error: null, explicitBreak: 0, intervals: [] };
  }

  if (start === end) {
    return {
      error: "The end time must be after the start time.",
      explicitBreak: 0,
      intervals: [],
    };
  }

  const endMinute = end < start ? end + 1440 : end;
  const breakText = String(input.breakMinutes ?? "").trim();
  const breakValue = Number(breakText);

  if (
    breakText.length > 0 &&
    (!Number.isInteger(breakValue) || breakValue < 0)
  ) {
    return {
      error: "Enter break minutes as a whole number.",
      explicitBreak: 0,
      intervals: [],
    };
  }

  const explicitBreak = Number.isFinite(breakValue) ? breakValue : 0;

  if (explicitBreak >= endMinute - start) {
    return {
      error: "Break minutes must be less than the worked time.",
      explicitBreak: 0,
      intervals: [],
    };
  }

  return {
    error: null,
    explicitBreak,
    intervals: [{ endMinute, startMinute: start }],
  };
};

const parseIntervalRanges = (
  intervalsInput: readonly { end: string; start: string }[]
) => {
  const intervals: PreviewInterval[] = [];

  for (const [index, interval] of intervalsInput.entries()) {
    const start = parseClock(interval.start);
    const end = parseClock(interval.end);

    if (start === null || end === null) {
      if (
        intervalsInput.length === 1 &&
        interval.start === "" &&
        interval.end === ""
      ) {
        return { error: null, intervals: [] };
      }

      return {
        error: `Interval ${index + 1}: enter a start and end time.`,
        intervals: [],
      };
    }

    if (start === end) {
      return {
        error: `Interval ${index + 1} must end after it starts.`,
        intervals: [],
      };
    }

    intervals.push({
      endMinute: end < start ? end + 1440 : end,
      startMinute: start,
    });
  }

  return { error: null, intervals };
};

const sortAndValidateIntervals = (intervals: readonly PreviewInterval[]) => {
  const sorted = [...intervals].toSorted(
    (left, right) => left.startMinute - right.startMinute
  );

  for (let index = 1; index < sorted.length; index += 1) {
    const previous = sorted[index - 1];
    const current = sorted[index];

    if (
      previous !== undefined &&
      current !== undefined &&
      current.startMinute < previous.endMinute
    ) {
      return {
        error: `Work intervals must not overlap. Check interval ${index + 1}.`,
        intervals: sorted,
      };
    }
  }

  return { error: null, intervals: sorted };
};

const resolvePreviewIntervals = (input: {
  breakMinutes: string | number;
  endTime: string;
  intervals: readonly { end: string; start: string }[];
  mode: "intervals" | "simple";
  startTime: string;
}) => {
  if (input.mode === "simple") {
    return parseSimpleRange(input);
  }

  const parsed = parseIntervalRanges(input.intervals);

  if (parsed.error !== null || parsed.intervals.length === 0) {
    return {
      error: parsed.error,
      explicitBreak: 0,
      intervals: parsed.intervals,
    };
  }

  const sorted = sortAndValidateIntervals(parsed.intervals);

  return {
    error: sorted.error,
    explicitBreak: 0,
    intervals: sorted.intervals,
  };
};

export const buildPreview = (input: {
  breakMinutes: string | number;
  dailyLimitMinutes: number;
  endTime: string;
  intervals: readonly { end: string; start: string }[];
  mode: "intervals" | "simple";
  scheduledWeekdays: readonly number[];
  startTime: string;
  workDate: string;
}) => {
  const resolved = resolvePreviewIntervals(input);

  if (resolved.error !== null) {
    return { days: [], error: resolved.error, totalMinutes: 0 };
  }

  if (resolved.intervals.length === 0) {
    return { days: [], error: null, totalMinutes: 0 };
  }

  const segments = splitPreview(resolved.intervals);

  const offsets = [
    ...new Set(segments.map((segment) => segment.dayOffset)),
  ].toSorted((left, right) => left - right);

  let remainingBreak = resolved.explicitBreak;
  const days: TimePreviewDay[] = [];

  for (const offset of offsets) {
    const daySegments = segments.filter(
      (segment) => segment.dayOffset === offset
    );

    const work = daySegments.reduce(
      (total, segment) => total + (segment.endMinute - segment.startMinute),
      0
    );

    const allocated = Math.min(remainingBreak, work);

    remainingBreak -= allocated;

    const renderedMinutes = Math.max(0, work - allocated);
    const date = addDaysDateOnly(input.workDate, offset);

    days.push({
      date,
      dayOffset: offset,
      excessMinutes: Math.max(0, renderedMinutes - input.dailyLimitMinutes),
      offSchedule: !input.scheduledWeekdays.includes(weekdayOfDate(date)),
      renderedMinutes,
    });
  }

  return {
    days,
    error: null,
    totalMinutes: days.reduce((total, day) => total + day.renderedMinutes, 0),
  };
};
