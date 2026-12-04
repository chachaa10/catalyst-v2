import { expectedRevisionOf } from "./clearance-decision.js";

export const reviewAnswers = ["approved", "returned", "rejected"] as const;

export type ReviewAnswer = (typeof reviewAnswers)[number];

export const reviewReasonMinLength = 10;

export const missingReviewRevisionMessage =
  "Reload the request. The decision needs the copy that waits for a check.";

export interface ReviewDecisionValues {
  answer: ReviewAnswer;

  expectedRevision: number | null;
  reason: string;
}

export interface ReviewDecisionCheck {
  fieldErrors: Record<string, string>;

  message: string | null;
  ok: boolean;
  values: ReviewDecisionValues;
}

export interface ReviewDecisionInput {
  answer: unknown;
  expectedRevision: unknown;
  reason: unknown;
}

const isString = (value: unknown): value is string => typeof value === "string";

const textOf = (value: string) => value.trim();

const answerOf: (value: string) => ReviewAnswer = (value) =>
  value === "approved" || value === "rejected" ? value : "returned";

export const checkReviewDecision = (input: ReviewDecisionInput) => {
  const fieldErrors: Record<string, string> = {};
  const answer = answerOf(isString(input.answer) ? input.answer : "");
  const expectedRevision = expectedRevisionOf(input.expectedRevision);
  const reason = isString(input.reason) ? textOf(input.reason) : "";

  if (expectedRevision === null) {
    fieldErrors.expectedRevision = missingReviewRevisionMessage;
  }

  if (answer !== "approved" && reason.length < reviewReasonMinLength) {
    fieldErrors.reason = `Name the item to correct in ${reviewReasonMinLength} characters or more.`;
  }

  return {
    fieldErrors,
    message: fieldErrors.expectedRevision ?? fieldErrors.reason ?? null,
    ok: Object.keys(fieldErrors).length === 0,
    values: { answer, expectedRevision, reason },
  };
};
