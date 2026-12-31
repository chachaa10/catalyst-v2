export interface TimeRangeFields {
  end: string;
  start: string;
}

export interface TimeRangeMinutes {
  endMinute: number;
  startMinute: number;
}

interface RangeIssue {
  index: number;
  message: string;
}

type RangeParseResult =
  | { readonly issues: RangeIssue[]; readonly ok: false }
  | { readonly ok: true; readonly ranges: TimeRangeMinutes[] };

export const maxRangesPerDay = 6;

const clockPattern = /^(?<hour>[01]\d|2[0-3]):(?<minute>[0-5]\d)$/u;

export const parseClockTime = (value: string) => {
  const match = clockPattern.exec(value.trim());

  if (!match) {
    return null;
  }

  const hour = Number(match.groups?.["hour"] ?? Number.NaN);
  const minute = Number(match.groups?.["minute"] ?? Number.NaN);

  if (Number.isNaN(hour) || Number.isNaN(minute)) {
    return null;
  }

  return hour * 60 + minute;
};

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

const parseRangeRow = (
  index: number,
  issues: RangeIssue[],
  range: TimeRangeFields
) => {
  if (hasHalfPair(range)) {
    issues.push({
      index,
      message: "Add both the time in and the time out for this range.",
    });

    return null;
  }

  const startMinute = parseClockTime(range.start.trim());
  const endMinute = parseClockTime(range.end.trim());

  if (startMinute === null || endMinute === null) {
    issues.push({ index, message: "Use a time like 08:30." });

    return null;
  }

  if (endMinute <= startMinute) {
    issues.push({
      index,
      message: "The time out must be after the time in.",
    });

    return null;
  }

  return { endMinute, startMinute };
};

export const parseDayRanges = (fields: readonly TimeRangeFields[]) => {
  const issues: RangeIssue[] = [];
  const parsed: TimeRangeMinutes[] = [];
  let nonEmptyCount = 0;

  for (const [index, range] of fields.entries()) {
    const startText = range.start.trim();
    const endText = range.end.trim();

    if (startText.length === 0 && endText.length === 0) {
      continue;
    }

    nonEmptyCount += 1;

    if (nonEmptyCount > maxRangesPerDay) {
      issues.push({
        index,
        message: `Keep to ${maxRangesPerDay} ranges a day.`,
      });
      continue;
    }

    const candidate = parseRangeRow(index, issues, range);

    if (candidate === null) {
      continue;
    }

    const overlap = parsed.find(
      (kept) =>
        candidate.startMinute < kept.endMinute &&
        kept.startMinute < candidate.endMinute
    );

    if (overlap) {
      issues.push({
        index,
        message: "This range overlaps another range on the same day.",
      });
      continue;
    }

    parsed.push(candidate);
  }

  if (issues.length > 0) {
    return { issues, ok: false } satisfies RangeParseResult;
  }

  return {
    ok: true,
    ranges: parsed.toSorted(
      (left, right) => left.startMinute - right.startMinute
    ),
  } satisfies RangeParseResult;
};

export const toRangeFields = (ranges: readonly TimeRangeMinutes[]) => {
  if (ranges.length === 0) {
    return [{ end: "", start: "" }];
  }

  return ranges.map((range) => ({
    end: formatClockTime(range.endMinute),
    start: formatClockTime(range.startMinute),
  }));
};

export const formatRange = (range: TimeRangeMinutes) =>
  `${formatClockTime(range.startMinute)} to ${formatClockTime(range.endMinute)}`;
