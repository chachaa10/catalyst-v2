export interface WarDayInput {
  accomplishments: string;
  netMinutes: number;
  ranges: readonly { endMinute: number; startMinute: number }[];
  workDate: string;
}

export const warDayMaxMinutes = 1440;
export const warWeekMaxMinutes = 7 * warDayMaxMinutes;

export const warDayProblems = (day: WarDayInput, weekStart: Date) => {
  const problems: string[] = [];
  const workDate = new Date(day.workDate);

  if (Number.isNaN(workDate.getTime())) {
    problems.push("Enter the day date.");

    return problems;
  }

  const offset = workDate.getTime() - weekStart.getTime();
  const dayIndex = Math.round(offset / 86_400_000);

  if (dayIndex < 0 || dayIndex > 6) {
    problems.push("Each day must fall inside the report week.");
  }

  if (day.accomplishments.trim().length === 0) {
    problems.push("Write the work for each day.");
  }

  if (
    !Number.isInteger(day.netMinutes) ||
    day.netMinutes < 0 ||
    day.netMinutes > warDayMaxMinutes
  ) {
    problems.push(`Enter each day between 0 and ${warDayMaxMinutes} minutes.`);
  }

  for (const range of day.ranges) {
    if (range.startMinute < 0 || range.endMinute > warDayMaxMinutes) {
      problems.push("Each time range must fall inside one day.");
    }

    if (range.endMinute <= range.startMinute) {
      problems.push("Each time range must end after it starts.");
    }
  }

  return problems;
};

export const weekMinutes = (days: readonly { netMinutes: number }[]) =>
  days.reduce((total, day) => total + day.netMinutes, 0);

export const weekNumberFor = (startsAt: Date, weekStart: Date) =>
  Math.max(
    1,
    Math.floor(
      (startOfWeek(weekStart).getTime() - startOfWeek(startsAt).getTime()) /
        (7 * 86_400_000)
    ) + 1
  );

export const startOfWeek = (date: Date) => {
  const day = new Date(
    Date.UTC(date.getUTCFullYear(), date.getUTCMonth(), date.getUTCDate())
  );

  const weekday = (day.getUTCDay() + 6) % 7;

  return new Date(day.getTime() - weekday * 86_400_000);
};

export const endOfWeek = (weekStart: Date) =>
  new Date(weekStart.getTime() + 6 * 86_400_000);

const warDecision = ["record", "return"] as const;

export type WarDecision = (typeof warDecision)[number];

export const warSubmissionStatuses = [
  "in_review",
  "returned",
  "recorded",
] as const;

export type WarSubmissionStatus = (typeof warSubmissionStatuses)[number];

export const contentHashPattern = /^[0-9a-f]{64}$/u;

export const narrativeStatuses = ["in_review", "returned", "accepted"] as const;

export type NarrativeStatus = (typeof narrativeStatuses)[number];

const narrativeDecisions = ["accept", "return"] as const;

export type NarrativeDecision = (typeof narrativeDecisions)[number];

export interface HoursProgress {
  recordedMinutes: number;

  targetMinutes: number | null;
}

export interface GateResult {
  reason: string | null;
  open: boolean;
}

export const hoursGate = (progress: HoursProgress) => {
  if (progress.targetMinutes === null || progress.targetMinutes <= 0) {
    return {
      open: false,
      reason: "The school has not confirmed the hours target for this program.",
    };
  }

  if (progress.recordedMinutes < progress.targetMinutes) {
    return {
      open: false,
      reason: "The recorded hours do not reach the program target yet.",
    };
  }

  return { open: true, reason: null };
};

export const minutesLabel = (minutes: number) => {
  const hours = Math.floor(minutes / 60);
  const rest = minutes % 60;

  if (hours === 0) {
    return `${rest} min`;
  }

  return rest === 0 ? `${hours} h` : `${hours} h ${rest} min`;
};

export type WarDayProblemReason =
  | "war_day_accomplishment_required"
  | "war_day_date_required"
  | "war_day_minutes_invalid"
  | "war_day_outside_week"
  | "war_day_range_order"
  | "war_day_range_outside";

export interface WarDayProblem {
  readonly reason: WarDayProblemReason;
}

export const warDayProblemReasons = (
  day: WarDayInput,
  weekStart: Date
): WarDayProblem[] => {
  const problems: WarDayProblem[] = [];
  const workDate = new Date(day.workDate);

  if (Number.isNaN(workDate.getTime())) {
    problems.push({ reason: "war_day_date_required" });

    return problems;
  }

  const offset = workDate.getTime() - weekStart.getTime();
  const dayIndex = Math.round(offset / 86_400_000);

  if (dayIndex < 0 || dayIndex > 6) {
    problems.push({ reason: "war_day_outside_week" });
  }

  if (day.accomplishments.trim().length === 0) {
    problems.push({ reason: "war_day_accomplishment_required" });
  }

  if (
    !Number.isInteger(day.netMinutes) ||
    day.netMinutes < 0 ||
    day.netMinutes > warDayMaxMinutes
  ) {
    problems.push({ reason: "war_day_minutes_invalid" });
  }

  for (const range of day.ranges) {
    if (range.startMinute < 0 || range.endMinute > warDayMaxMinutes) {
      problems.push({ reason: "war_day_range_outside" });
    }

    if (range.endMinute <= range.startMinute) {
      problems.push({ reason: "war_day_range_order" });
    }
  }

  return problems;
};
