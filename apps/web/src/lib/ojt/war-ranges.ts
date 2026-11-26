/**
 * The time ranges of one WAR day.
 *
 * A day can hold more than one range, for example a morning shift and an
 * evening shift. A range records when the student worked. It never sets the net
 * time of the day, because the student enters the net time after breaks.
 *
 * The parser keeps every range that the student typed. It never merges or
 * overwrites a range, and it reports the exact range that needs a fix.
 */

/** One range as the form holds it. An empty pair means "no range added". */
export interface TimeRangeFields {
  end: string;
  start: string;
}

/** One range in minutes from midnight. */
export interface TimeRangeMinutes {
  endMinute: number;
  startMinute: number;
}

/** One problem, tied to the range that caused it. */
export interface RangeIssue {
  index: number;
  message: string;
}

export type RangeParseResult =
  | { readonly issues: RangeIssue[]; readonly ok: false }
  | { readonly ok: true; readonly ranges: TimeRangeMinutes[] };

/** The most ranges one day may hold. A day above this is a typo. */
export const maxRangesPerDay = 6;

const clockPattern = /^(?<hour>[01]\d|2[0-3]):(?<minute>[0-5]\d)$/u;

/** Read `08:30` as 510 minutes. A bad value returns `null`. */
export const parseClockTime = (value: string): number | null => {
  const match = clockPattern.exec(value.trim());
  if (!match) {
    return null;
  }
  const hour = Number(match.groups?.hour ?? Number.NaN);
  const minute = Number(match.groups?.minute ?? Number.NaN);
  if (Number.isNaN(hour) || Number.isNaN(minute)) {
    return null;
  }
  return hour * 60 + minute;
};

/** Write 510 minutes as `08:30`. */
export const formatClockTime = (minutes: number) => {
  const whole = Math.max(0, Math.trunc(minutes));
  const hours = Math.floor(whole / 60);
  const rest = whole % 60;
  return `${String(hours).padStart(2, "0")}:${String(rest).padStart(2, "0")}`;
};

const hasHalfPair = (range: TimeRangeFields) => {
  const hasStart = range.start.trim().length > 0;
  const hasEnd = range.end.trim().length > 0;
  return hasStart !== hasEnd;
};

/**
 * Parse the ranges of one day.
 *
 * - A pair with two empty fields adds no range.
 * - A pair with one empty field fails, so a shift cannot lose its end.
 * - A range that ends before it starts fails.
 * - A range that overlaps an earlier range on the same day fails.
 */
export const parseDayRanges = (
  fields: readonly TimeRangeFields[]
): RangeParseResult => {
  const issues: RangeIssue[] = [];
  const parsed: TimeRangeMinutes[] = [];

  for (const [index, range] of fields.entries()) {
    const startText = range.start.trim();
    const endText = range.end.trim();

    if (startText.length === 0 && endText.length === 0) {
      continue;
    }

    if (hasHalfPair(range)) {
      issues.push({
        index,
        message: "Add both the time in and the time out for this range.",
      });
      continue;
    }

    const startMinute = parseClockTime(startText);
    const endMinute = parseClockTime(endText);

    if (startMinute === null || endMinute === null) {
      issues.push({ index, message: "Use a time like 08:30." });
      continue;
    }

    if (endMinute <= startMinute) {
      issues.push({
        index,
        message: "The time out must be after the time in.",
      });
      continue;
    }

    const overlap = parsed.find(
      (kept) => startMinute < kept.endMinute && kept.startMinute < endMinute
    );

    if (overlap) {
      issues.push({
        index,
        message: "This range overlaps another range on the same day.",
      });
      continue;
    }

    parsed.push({ endMinute, startMinute });
  }

  if (issues.length > 0) {
    return { issues, ok: false };
  }

  return {
    ok: true,
    ranges: parsed.toSorted(
      (left, right) => left.startMinute - right.startMinute
    ),
  };
};

/** The form fields for the saved ranges of one day. */
export const toRangeFields = (
  ranges: readonly TimeRangeMinutes[]
): TimeRangeFields[] => {
  if (ranges.length === 0) {
    return [{ end: "", start: "" }];
  }

  return ranges.map((range) => ({
    end: formatClockTime(range.endMinute),
    start: formatClockTime(range.startMinute),
  }));
};

/** Show the ranges of one day as `08:00 to 12:00`. */
export const formatRange = (range: TimeRangeMinutes) =>
  `${formatClockTime(range.startMinute)} to ${formatClockTime(range.endMinute)}`;
