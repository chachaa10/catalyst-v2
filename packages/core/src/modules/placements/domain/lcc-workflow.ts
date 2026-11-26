/**
 * The LCC OJT workflow from the confirmed baseline.
 * Both placement routes pass the same adviser folder check. The journal is
 * private. The adviser records hours from signed WARs and decides the finished
 * Narrative Report. All hours are integer minutes, and no value is rounded
 * before a target comparison.
 */
export const clearanceEvidenceKinds = [
  "company_acceptance",
  "memorandum_of_agreement",
  "statement_of_co_responsibility",
] as const;

export type ClearanceEvidenceKind = (typeof clearanceEvidenceKinds)[number];

export const clearanceEvidenceLabels: Record<ClearanceEvidenceKind, string> = {
  company_acceptance: "Company acceptance form",
  memorandum_of_agreement: "MOA",
  statement_of_co_responsibility: "SCR",
};

export const clearanceDecisions = ["clear", "return"] as const;

export type ClearanceDecision = (typeof clearanceDecisions)[number];

export const clearanceStatuses = ["pending", "cleared", "cancelled"] as const;

export type ClearanceStatus = (typeof clearanceStatuses)[number];

/** The clearance submission states from the schema. */
export const clearanceSubmissionDecisions = [
  "in_review",
  "returned",
  "cleared",
] as const;

export type ClearanceSubmissionDecision =
  (typeof clearanceSubmissionDecisions)[number];

/** A returned folder comes back as a new submission of the same clearance. */
export const acceptsClearanceSubmission = (
  status: ClearanceSubmissionDecision | null
): boolean => status === null || status === "returned";

/** The adviser clears the folder, or returns the full set with a reason. */
export const clearanceDecisionIsComplete = (input: {
  decision: ClearanceDecision;
  endsAt: Date | null;
  reason: string;
  startsAt: Date | null;
  supervisorName: string;
}): string | null => {
  if (input.decision === "return") {
    return input.reason.trim().length >= 5
      ? null
      : "Write a reason with 5 characters or more.";
  }
  if (!input.startsAt || !input.endsAt) {
    return "Enter the start and end dates from the acceptance form.";
  }
  if (input.endsAt.getTime() <= input.startsAt.getTime()) {
    return "The end date must follow the start date.";
  }
  return input.supervisorName.trim().length > 0
    ? null
    : "Enter the supervisor name from the acceptance form.";
};

export const journalBodyMaxLength = 4000;

export const journalProblems = (input: {
  body: string;
  entryDate: Date;
}): string[] => {
  const problems: string[] = [];
  if (input.body.trim().length === 0) {
    problems.push("Write the note.");
  }
  if (input.body.length > journalBodyMaxLength) {
    problems.push(`Keep the note to ${journalBodyMaxLength} characters.`);
  }
  if (Number.isNaN(input.entryDate.getTime())) {
    problems.push("Enter the note date.");
  }
  return problems;
};

/** One draft day of a WAR. */
export interface WarDayInput {
  accomplishments: string;
  netMinutes: number;
  ranges: readonly { endMinute: number; startMinute: number }[];
  workDate: string;
}

export const warDayMaxMinutes = 1440;
export const warWeekMaxMinutes = 7 * warDayMaxMinutes;

export const warDayProblems = (day: WarDayInput, weekStart: Date): string[] => {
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

export const weekMinutes = (days: readonly { netMinutes: number }[]): number =>
  days.reduce((total, day) => total + day.netMinutes, 0);

/** The week number inside the placement, counted from the first Monday. */
export const weekNumberFor = (startsAt: Date, weekStart: Date): number =>
  Math.max(
    1,
    Math.floor(
      (startOfWeek(weekStart).getTime() - startOfWeek(startsAt).getTime()) /
        (7 * 86_400_000)
    ) + 1
  );

export const startOfWeek = (date: Date): Date => {
  const day = new Date(
    Date.UTC(date.getUTCFullYear(), date.getUTCMonth(), date.getUTCDate())
  );
  const weekday = (day.getUTCDay() + 6) % 7;
  return new Date(day.getTime() - weekday * 86_400_000);
};

export const endOfWeek = (weekStart: Date): Date =>
  new Date(weekStart.getTime() + 6 * 86_400_000);

export const warDecision = ["record", "return"] as const;

export type WarDecision = (typeof warDecision)[number];

export const warSubmissionStatuses = [
  "in_review",
  "returned",
  "recorded",
] as const;

export type WarSubmissionStatus = (typeof warSubmissionStatuses)[number];

/** The signed copy holds 64 lowercase hex characters of its own hash. */
export const contentHashPattern = /^[0-9a-f]{64}$/u;

export const narrativeStatuses = ["in_review", "returned", "accepted"] as const;

export type NarrativeStatus = (typeof narrativeStatuses)[number];

export const narrativeDecisions = ["accept", "return"] as const;

export type NarrativeDecision = (typeof narrativeDecisions)[number];

export interface HoursProgress {
  /** The minutes from recorded signed WARs. */
  recordedMinutes: number;
  /** The program target. It stays `null` until the school confirms it. */
  targetMinutes: number | null;
}

export interface GateResult {
  /** The reason the gate is closed. It names the next step. */
  reason: string | null;
  open: boolean;
}

/**
 * The PEF download opens at the target.
 * The Narrative Report acceptance uses the same comparison at the decision.
 * No value is rounded.
 */
export const hoursGate = (progress: HoursProgress): GateResult => {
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

export const minutesLabel = (minutes: number): string => {
  const hours = Math.floor(minutes / 60);
  const rest = minutes % 60;
  if (hours === 0) {
    return `${rest} min`;
  }
  return rest === 0 ? `${hours} h` : `${hours} h ${rest} min`;
};
