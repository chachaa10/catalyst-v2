/**
 * The company review decision. The Company Auditor names the check, the copy
 * that waits, and the reason. One decision owner decides each check, so a form
 * that names no copy never reaches the server as a decision.
 */
import { expectedRevisionOf } from "./clearance-decision.js";

export const reviewAnswers = ["approved", "returned", "rejected"] as const;

export type ReviewAnswer = (typeof reviewAnswers)[number];

export const reviewReasonMinLength = 10;

/** The message that names the one fix for a decision with no copy. */
export const missingReviewRevisionMessage =
  "Reload the request. The decision needs the copy that waits for a check.";

export interface ReviewDecisionValues {
  answer: ReviewAnswer;
  /** The revision that the screen read. A decision needs it. */
  expectedRevision: number | null;
  reason: string;
}

export interface ReviewDecisionCheck {
  fieldErrors: Record<string, string>;
  /** The first field error, for the one banner that the screen shows. */
  message: string | null;
  ok: boolean;
  values: ReviewDecisionValues;
}

export interface ReviewDecisionInput {
  answer: unknown;
  expectedRevision: unknown;
  reason: unknown;
}

const textOf = (value: unknown): string =>
  typeof value === "string" ? value.trim() : "";

const answerOf = (value: unknown): ReviewAnswer =>
  value === "approved" || value === "rejected" ? value : "returned";

/**
 * Check one decision. An unknown answer reads as a return, so a broken form
 * never approves a check. A return or a rejection names the item to correct.
 */
export const checkReviewDecision = (
  input: ReviewDecisionInput
): ReviewDecisionCheck => {
  const fieldErrors: Record<string, string> = {};
  const answer = answerOf(input.answer);
  const expectedRevision = expectedRevisionOf(input.expectedRevision);
  const reason = textOf(input.reason);

  if (expectedRevision === null) {
    fieldErrors["expectedRevision"] = missingReviewRevisionMessage;
  }
  if (answer !== "approved" && reason.length < reviewReasonMinLength) {
    fieldErrors["reason"] =
      `Name the item to correct in ${reviewReasonMinLength} characters or more.`;
  }

  return {
    fieldErrors,
    message: fieldErrors["expectedRevision"] ?? fieldErrors["reason"] ?? null,
    ok: Object.keys(fieldErrors).length === 0,
    values: { answer, expectedRevision, reason },
  };
};
