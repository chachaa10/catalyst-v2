import { createHash } from "node:crypto";

import { Effect, Option } from "effect";

import { weekNumberFor } from "./records-workflow";
import {
  addDaysToDateOnly,
  dateOnlyToUtc,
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

const isRecord = (value: unknown): value is Record<string, unknown> =>
  typeof value === "object" && value !== null && !Array.isArray(value);

const parseJsonValue = (value: string): unknown =>
  Option.getOrElse(
    Effect.runSync(
      Effect.option(
        Effect.try({
          catch: () => null,
          try: () => JSON.parse(value) as unknown,
        })
      )
    ),
    () => null
  );

export const decodeWarSummary = (
  summary: string | null | undefined
): WarSummaryDecoded => {
  const raw = summary?.trim() ?? "";

  if (raw.length === 0) {
    return { accomplishments: {}, legacySummary: null };
  }

  const parsed = parseJsonValue(raw);

  if (
    isRecord(parsed) &&
    parsed["warV"] === warSummaryVersion &&
    isRecord(parsed["accomplishments"])
  ) {
    const entries = Object.entries(parsed["accomplishments"]).filter(
      (entry): entry is [string, string] => typeof entry[1] === "string"
    );

    return {
      accomplishments: Object.fromEntries(entries),
      legacySummary: null,
    };
  }

  return { accomplishments: {}, legacySummary: raw };
};

export const encodeWarSummary = (
  accomplishments: Readonly<Record<string, string>>
) => {
  const entries = Object.entries(accomplishments)
    .map(([date, value]) => [date, value.trim()] as const)
    .filter(([, value]) => value.length > 0)
    .toSorted(([left], [right]) => (left < right ? -1 : left > right ? 1 : 0));

  return JSON.stringify({
    warV: warSummaryVersion,
    accomplishments: Object.fromEntries(entries),
  });
};

export const normalizeWarWeek = (value: string): string | null => {
  const trimmed = value.trim();

  return isValidDateOnly(trimmed) ? startOfWeekDateOnly(trimmed) : null;
};

export const warWeekEnd = (weekStart: string) =>
  addDaysToDateOnly(weekStart, 6);

export const warWeekDays = (weekStart: string): string[] =>
  Array.from({ length: 7 }, (_, index) => addDaysToDateOnly(weekStart, index));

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
}): string[] => {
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
): WarDerivedDay[] => {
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

      return left.slug < right.slug ? -1 : left.slug > right.slug ? 1 : 0;
    });

    const first = dayRecords[0];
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

export const warAccomplishmentProblem = (value: string): string | null => {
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
  days: readonly WarDerivedDay[];
  placementId: string;
  studentId: string;
  weekStart: string;
}) => {
  const payload = {
    accomplishments: input.accomplishments,
    days: input.days.map((day) => ({
      accomplishments: (input.accomplishments[day.date] ?? "").trim(),
      date: day.date,
      timeRecords: day.records
        .toSorted((left, right) =>
          left.slug < right.slug ? -1 : left.slug > right.slug ? 1 : 0
        )
        .map((record) => ({
          id: record.slug,
          renderedMinutes: record.renderedMinutes,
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

export const warLockedReason = (status: string): string | null => {
  if (status === "submitted") {
    return "This report is waiting for adviser review. It is locked until your adviser returns it with feedback or approves it.";
  }

  if (status === "approved") {
    return "Your adviser approved this report. Approved reports are read-only.";
  }

  return null;
};

export const warNotEditableReason = (status: string): string | null => {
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

export const warRecordStatusLabel = (status: string): string => {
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

export const warAccomplishmentProblemReason = (
  value: string
): WarAccomplishmentProblemReason | null => {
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
): WarCompletionIssue[] => {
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
