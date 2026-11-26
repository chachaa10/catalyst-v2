/**
 * The adviser clearance decision. One decision clears the student to start, or
 * returns the full folder for correction. The screen names the student, the
 * company, and the effect before the adviser commits, so the rules for the
 * fields and the effect text live here.
 */
import { formatDate } from "./format.js";

export type ClearanceDecision = "cleared" | "returned";

export const returnReasonMinLength = 10;

/** A revision is a positive whole count. */
const isCount = (revision: number): boolean =>
  Number.isSafeInteger(revision) && revision > 0;

export interface ClearanceDecisionValues {
  decision: ClearanceDecision;
  endsAt: string;
  /** The revision that the screen read. A decision needs it. */
  expectedRevision: number | null;
  reason: string;
  startsAt: string;
  supervisorName: string;
}

export interface ClearanceDecisionCheck {
  fieldErrors: Record<string, string>;
  ok: boolean;
  values: ClearanceDecisionValues;
}

export interface ClearanceDecisionInput {
  decision: unknown;
  endsAt: unknown;
  expectedRevision: unknown;
  reason: unknown;
  startsAt: unknown;
  supervisorName: unknown;
}

const textOf = (value: unknown): string =>
  typeof value === "string" ? value.trim() : "";

/** A `date` input value, or `null` when the text is not a calendar day. */
const calendarDay = (value: string): string | null => {
  if (!/^\d{4}-\d{2}-\d{2}$/u.test(value)) {
    return null;
  }
  const [year, month, day] = value.split("-").map(Number);
  const date = new Date(Date.UTC(year ?? 0, (month ?? 0) - 1, day ?? 0));
  const isDay =
    date.getUTCFullYear() === year &&
    date.getUTCMonth() === (month ?? 0) - 1 &&
    date.getUTCDate() === day;
  return isDay ? value : null;
};

/** The message that names the one fix for a decision with no copy. */
export const missingRevisionMessage =
  "Reload the folder. The decision needs the copy that waits for a check.";

/**
 * Check one decision. An unknown decision reads as a return, so a broken form
 * never clears a student by accident. A decision without a revision names no
 * copy, so it never reaches the server as a decision.
 */
export const checkClearanceDecision = (
  input: ClearanceDecisionInput
): ClearanceDecisionCheck => {
  const fieldErrors: Record<string, string> = {};
  const decision: ClearanceDecision =
    input.decision === "cleared" ? "cleared" : "returned";
  const expectedRevision = expectedRevisionOf(input.expectedRevision);
  const reason = textOf(input.reason);
  const supervisorName = textOf(input.supervisorName);
  const startsAt = calendarDay(textOf(input.startsAt)) ?? "";
  const endsAt = calendarDay(textOf(input.endsAt)) ?? "";

  if (expectedRevision === null) {
    fieldErrors.expectedRevision = missingRevisionMessage;
  }

  if (decision === "returned") {
    if (reason.length < returnReasonMinLength) {
      fieldErrors.reason = `Name the item to correct in ${returnReasonMinLength} characters or more.`;
    }
    return {
      fieldErrors,
      ok: Object.keys(fieldErrors).length === 0,
      values: {
        decision,
        endsAt,
        expectedRevision,
        reason,
        startsAt,
        supervisorName,
      },
    };
  }

  if (startsAt === "") {
    fieldErrors.startsAt = "Enter the OJT start date.";
  }
  if (endsAt === "") {
    fieldErrors.endsAt = "Enter the OJT end date.";
  } else if (startsAt !== "" && endsAt <= startsAt) {
    fieldErrors.endsAt = "The end date must follow the start date.";
  }
  if (supervisorName.length < 2) {
    fieldErrors.supervisorName = "Enter the company supervisor name.";
  }

  return {
    fieldErrors,
    ok: Object.keys(fieldErrors).length === 0,
    values: {
      decision,
      endsAt,
      expectedRevision,
      reason,
      startsAt,
      supervisorName,
    },
  };
};

/**
 * The revision that the screen read. The screen holds a number, and the form
 * posts it as text. A blank or odd value names no copy.
 */
export const expectedRevisionOf = (value: unknown): number | null => {
  if (typeof value === "number") {
    return isCount(value) ? value : null;
  }
  const raw = textOf(value);
  if (!/^\d+$/u.test(raw)) {
    return null;
  }
  const revision = Number(raw);
  return isCount(revision) ? revision : null;
};

/**
 * Name the student, the company, and the effect of the decision.
 * The adviser reads this line before the decision is written.
 */
export const clearanceDecisionEffect = (input: {
  companyName: string;
  decision: ClearanceDecision;
  endsAt: string;
  startsAt: string;
  studentName: string;
}): string => {
  if (input.decision === "returned") {
    return `Return the folder to ${input.studentName}. The student reads the reason beside the checklist. The student sends the full corrected set. OJT cannot start before clearance.`;
  }
  return `Clear ${input.studentName} to start OJT at ${input.companyName} from ${formatDate(
    input.startsAt
  )} to ${formatDate(
    input.endsAt
  )}. The adviser writes one clearance decision. The student can start OJT.`;
};

/** The notice that the decision screen shows after the write. */
export const clearanceDecisionNotice = (decision: ClearanceDecision): string =>
  decision === "cleared"
    ? "The student is cleared to start. An accepted offer alone never starts OJT."
    : "The folder is back with the student. OJT cannot start before clearance.";
