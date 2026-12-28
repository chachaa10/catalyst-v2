import { createHash } from "node:crypto";

import { Option, Schema } from "effect";

import { weekNumberFor } from "./records-workflow";
import {
  addDaysToDateOnly,
  dateOnlyToUtc,
  endOfWeekDateOnly,
  isValidDateOnly,
  startOfWeekDateOnly,
} from "./time-calendar";

export const warReportStatuses = [
  "draft",
  "submitted",
  "needs_revision",
  "approved",
  "rejected",
] as const;

export type WarReportStatus = (typeof warReportStatuses)[number];

export const editableWarStatuses = [
  "draft",
  "needs_revision",
  "rejected",
] as const;

export const warAccomplishmentMinLength = 10;
export const warAccomplishmentMaxLength = 2000;
export const warSummaryVersion = 1;

export interface WarSummaryDecoded {
  readonly accomplishments: Readonly<Record<string, string>>;
  readonly legacySummary: string | null;
}

export interface WarTimeRecordFact {
  readonly breakMinutes: number;
  readonly renderedMinutes: number;
  readonly slug: string;
  readonly status: string;
  readonly timeIn: string;
  readonly timeOut: string;
  readonly workDate: string;
}

export interface WarDerivedDay {
  readonly breakMinutes: number;
  readonly date: string;
  readonly netMinutes: number;
  readonly records: readonly WarTimeRecordFact[];
  readonly statuses: readonly string[];
  readonly timeIn: string | null;
  readonly timeOut: string | null;
  readonly worked: boolean;
}

const warSummarySchema = Schema.Struct({
  accomplishments: Schema.Record(Schema.String, Schema.String),
  warV: Schema.Literal(warSummaryVersion),
});

const decodeWarSummaryJson = Schema.decodeOption(
  Schema.fromJsonString(warSummarySchema)
);

const emptyWarSummary: WarSummaryDecoded = {
  accomplishments: {},
  legacySummary: null,
};

export const decodeWarSummary = (summary: string | null | undefined) => {
  const raw = summary?.trim() ?? "";

  if (raw.length === 0) {
    return emptyWarSummary;
  }

  const parsed = decodeWarSummaryJson(raw);

  if (Option.isSome(parsed)) {
    return {
      accomplishments: parsed.value.accomplishments,
      legacySummary: null,
    } satisfies WarSummaryDecoded;
  }

  const legacy: WarSummaryDecoded = {
    accomplishments: {},
    legacySummary: raw,
  };

  return legacy;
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

export const encodeWarSummary = (
  accomplishments: Readonly<Record<string, string>>
) => {
  const entries = Object.entries(accomplishments)
    .map(([date, value]) => [date, value.trim()] as const)
    .filter(([, value]) => value.length > 0)
    .toSorted(([left], [right]) => compareText(left, right));

  return JSON.stringify({
    warV: warSummaryVersion,
    accomplishments: Object.fromEntries(entries),
  });
};

export const normalizeWarWeek = (value: string) => {
  const trimmed = value.trim();

  return isValidDateOnly(trimmed) ? startOfWeekDateOnly(trimmed) : null;
};

export const warWeekEnd = (weekStart: string) => endOfWeekDateOnly(weekStart);

export const warWeekDays = (weekStart: string) => {
  const days: string[] = [];

  for (let index = 0; index < 7; index += 1) {
    days.push(addDaysToDateOnly(weekStart, index));
  }

  return days;
};

export const warWeekNumber = (officialStartDate: string, weekStart: string) =>
  weekNumberFor(dateOnlyToUtc(officialStartDate), dateOnlyToUtc(weekStart));

export const warUpperDate = (input: {
  completedDate: string | null;
  officialCompletionDate: string | null;
  today: string;
}) => {
  let upper = input.today;

  for (const candidate of [input.officialCompletionDate, input.completedDate]) {
    if (candidate !== null && candidate.length > 0 && candidate < upper) {
      upper = candidate;
    }
  }

  return upper;
};

export const warAuthorizedWeekStarts = (input: {
  officialStartDate: string;
  upperDate: string;
}) => {
  const first = startOfWeekDateOnly(input.officialStartDate);
  const last = startOfWeekDateOnly(input.upperDate);

  if (input.upperDate < input.officialStartDate || last < first) {
    return [];
  }

  const weeks: string[] = [];
  let cursor = first;

  while (cursor <= last) {
    weeks.push(cursor);
    cursor = addDaysToDateOnly(cursor, 7);
  }

  return weeks;
};

export const warDateAuthorized = (input: {
  date: string;
  officialStartDate: string;
  upperDate: string;
}) => input.date >= input.officialStartDate && input.date <= input.upperDate;

export const deriveWarDays = (
  weekStart: string,
  records: readonly WarTimeRecordFact[]
) => {
  const byDate = new Map<string, WarTimeRecordFact[]>();

  for (const record of records) {
    const bucket = byDate.get(record.workDate) ?? [];

    bucket.push(record);
    byDate.set(record.workDate, bucket);
  }

  return warWeekDays(weekStart).map((date) => {
    const dayRecords = (byDate.get(date) ?? []).toSorted((left, right) => {
      if (left.timeIn !== right.timeIn) {
        return left.timeIn < right.timeIn ? -1 : 1;
      }

      return compareText(left.slug, right.slug);
    });

    const [first] = dayRecords;
    const last = dayRecords.at(-1);

    return {
      breakMinutes: dayRecords.reduce(
        (total, record) => total + record.breakMinutes,
        0
      ),
      date,
      netMinutes: dayRecords.reduce(
        (total, record) => total + record.renderedMinutes,
        0
      ),
      records: dayRecords,
      statuses: [...new Set(dayRecords.map((record) => record.status))],
      timeIn: first?.timeIn ?? null,
      timeOut: last?.timeOut ?? null,
      worked: dayRecords.length > 0,
    };
  });
};

export const warAccomplishmentProblem = (value: string) => {
  const text = value.trim();

  if (text.length === 0) {
    return "Describe what you accomplished for this day.";
  }

  if (text.length < warAccomplishmentMinLength) {
    return `Describe what you accomplished for this day in at least ${warAccomplishmentMinLength} characters.`;
  }

  return null;
};

export const warCompletionProblems = (
  days: readonly WarDerivedDay[],
  accomplishments: Readonly<Record<string, string>>
) => {
  const fieldErrors: Record<string, string> = {};

  for (const day of days) {
    if (!day.worked) {
      continue;
    }

    const problem = warAccomplishmentProblem(accomplishments[day.date] ?? "");

    if (problem !== null) {
      fieldErrors[`accomplishment_${day.date}`] = problem;
    }
  }

  return fieldErrors;
};

export const warContentHash = (input: {
  accomplishments: Readonly<Record<string, string>>;
  dayStatuses: WarDayStatusMap | null | undefined;
  days: readonly WarDerivedDay[];
  placementId: string;
  studentId: string;
  weekStart: string;
}) => {
  const accomplishments = Object.entries(input.accomplishments)
    .map(([date, value]) => [date, value.trim()] as const)
    .filter(([, value]) => value.length > 0)
    .toSorted(([left], [right]) => compareText(left, right));

  const dayStatuses = Object.entries(input.dayStatuses ?? {})
    .flatMap(([date, status]) =>
      status === undefined ? [] : [[date, status] as const]
    )
    .toSorted(([left], [right]) => compareText(left, right));

  const statusByDate = new Map(dayStatuses);

  const payload = {
    accomplishments: Object.fromEntries(accomplishments),
    dayStatuses: Object.fromEntries(dayStatuses),
    days: input.days.map((day) => ({
      accomplishments: (input.accomplishments[day.date] ?? "").trim(),
      breakMinutes: day.breakMinutes,
      date: day.date,
      dayStatus: statusByDate.get(day.date) ?? null,
      netMinutes: day.netMinutes,
      timeIn: day.timeIn,
      timeOut: day.timeOut,
      timeRecords: day.records
        .toSorted((left, right) => compareText(left.slug, right.slug))
        .map((record) => ({
          breakMinutes: record.breakMinutes,
          id: record.slug,
          renderedMinutes: record.renderedMinutes,
          timeIn: record.timeIn,
          timeOut: record.timeOut,
        })),
    })),
    placementId: input.placementId,
    studentId: input.studentId,
    v: warSummaryVersion,
    weekStart: input.weekStart,
  };

  return createHash("sha256").update(JSON.stringify(payload)).digest("hex");
};

export const warStatusEditable = (status: string) =>
  editableWarStatuses.some((candidate) => candidate === status);

export const warLockedReason = (status: string) => {
  if (status === "submitted") {
    return "This report is waiting for adviser review. It is locked until your adviser returns it with feedback or approves it.";
  }

  if (status === "approved") {
    return "Your adviser approved this report. Approved reports are read-only.";
  }

  return null;
};

export const warNotEditableReason = (status: string) => {
  if (status === "submitted") {
    return "This report is already waiting for adviser review. Your adviser returns it with feedback or approves it.";
  }

  if (status === "approved") {
    return "Your adviser already approved this report. Approved reports cannot be changed.";
  }

  return null;
};

export const warSubmitStatuses = [
  "draft",
  "needs_revision",
  "rejected",
] as const;

export const warCanSubmitFrom = (status: string | null) =>
  status === null ||
  warReportStatuses.some(
    (candidate) =>
      candidate === status &&
      warSubmitStatuses.some((allowed) => allowed === candidate)
  );

export const warRecordStatusLabel = (status: string) => {
  if (status === "approved") {
    return "Approved";
  }

  if (status === "submitted") {
    return "Submitted";
  }

  if (status === "needs_revision") {
    return "Needs revision";
  }

  if (status === "rejected") {
    return "Rejected";
  }

  return "Draft";
};

export type WarAccomplishmentProblemReason =
  | "war_accomplishment_missing"
  | "war_accomplishment_too_short";

export const warAccomplishmentProblemReason = (value: string) => {
  const text = value.trim();

  if (text.length === 0) {
    return "war_accomplishment_missing";
  }

  if (text.length < warAccomplishmentMinLength) {
    return "war_accomplishment_too_short";
  }

  return null;
};

export interface WarCompletionIssue {
  readonly field: string;
  readonly reason: WarAccomplishmentProblemReason;
}

export const warCompletionIssueReasons = (
  days: readonly WarDerivedDay[],
  accomplishments: Readonly<Record<string, string>>
) => {
  const issues: WarCompletionIssue[] = [];

  for (const day of days) {
    if (!day.worked) {
      continue;
    }

    const reason = warAccomplishmentProblemReason(
      accomplishments[day.date] ?? ""
    );

    if (reason !== null) {
      issues.push({ field: `accomplishment_${day.date}`, reason });
    }
  }

  return issues;
};

export const warDayStatusKeys = [
  "worked",
  "absent",
  "no_duty",
  "day_off",
  "holiday",
] as const;

export type WarDayStatusKey = (typeof warDayStatusKeys)[number];

export type WarDayStatusMap = Readonly<
  Partial<Record<string, WarDayStatusKey>>
>;

export const warDayStatusMapSchema = Schema.Record(
  Schema.String,
  Schema.Literals(warDayStatusKeys)
);

const decodeWarDayStatusesJsonOption = Schema.decodeOption(
  Schema.fromJsonString(warDayStatusMapSchema)
);

export const isWarDayStatusKey = (value: unknown): value is WarDayStatusKey =>
  typeof value === "string" &&
  warDayStatusKeys.some((status) => status === value);

export const decodeWarDayStatuses = (
  value: WarDayStatusMap | null | undefined
) => value ?? null;

export const decodeWarDayStatusesJson = (value: string | null | undefined) => {
  const text = value?.trim() ?? "";

  if (text.length === 0) {
    return null;
  }

  const parsed = decodeWarDayStatusesJsonOption(text);

  return Option.isSome(parsed) ? parsed.value : null;
};

export const encodeWarDayStatuses = (statuses: WarDayStatusMap) =>
  JSON.stringify(
    Object.fromEntries(
      Object.entries(statuses).filter(([, status]) => isWarDayStatusKey(status))
    )
  );

export type WarRestProblemReason = "war_rest_day_required";

export const warQualifiesAsRest = (status: WarDayStatusKey | undefined) =>
  status === "day_off" || status === "no_duty" || status === "holiday";

export const warRestProblem = (input: {
  officialStartDate: string;
  statuses: WarDayStatusMap | null | undefined;
  upperDate: string;
  weekEnd: string;
  weekStart: string;
  workedDates: readonly string[];
}) => {
  if (
    input.officialStartDate > input.weekStart ||
    input.upperDate < input.weekEnd
  ) {
    return null;
  }

  const statuses = input.statuses ?? {};
  const worked = new Set(input.workedDates);

  const hasRest = warWeekDays(input.weekStart).some(
    (date) => !worked.has(date) && warQualifiesAsRest(statuses[date])
  );

  return hasRest ? null : ("war_rest_day_required" as const);
};
