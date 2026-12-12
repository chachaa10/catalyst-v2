import type { Actor } from "@catalyst-v2/core/identity";
import { Result, Schema } from "effect";

import {
  claimReviewRequest,
  decideReviewRequest,
  declareConflict,
} from "./company-manager.server.js";
import type { OjtFailure } from "./result.server.js";

const failure = (code: OjtFailure["code"], message: string) => ({
  code,
  message,
});

export const reviewReasonMinLength = 10;
export const reviewReasonMaxLength = 2000;

const bound = {
  assignment: Schema.String.pipe(
    Schema.check(Schema.isMinLength(1, { message: "Reopen the request." }))
  ),
  requestId: Schema.String.pipe(
    Schema.check(Schema.isMinLength(1, { message: "Reopen the request." }))
  ),
};

const revisionMessage =
  "Reload the request. The decision needs the copy that waits for a check.";

export const claimSchema = Schema.Struct(bound);
export const conflictSchema = Schema.Struct(bound);

export const decideSchema = Schema.Struct({
  ...bound,
  decision: Schema.Literals(["approved", "returned", "rejected"]),
  expectedRevision: Schema.String.pipe(
    Schema.check(
      Schema.isPattern(/^\d+$/u, { message: revisionMessage }),
      Schema.makeFilter(
        (value: string) =>
          (Number.isSafeInteger(Number(value)) && Number(value) > 0) ||
          revisionMessage
      )
    )
  ),
  reason: Schema.String.pipe(
    Schema.check(
      Schema.isTrimmed(),
      Schema.isMaxLength(reviewReasonMaxLength, {
        message: `Keep the reason to ${reviewReasonMaxLength} characters.`,
      })
    )
  ),
});

export type ClaimValues = Schema.Schema.Type<typeof claimSchema>;

export type ConflictValues = Schema.Schema.Type<typeof conflictSchema>;

export type DecideValues = Schema.Schema.Type<typeof decideSchema>;

const decideFailureMessage = (error: Schema.SchemaError) => {
  const [first] = error.message.split("\n");
  const message = first?.trim() ?? "";

  return message !== "" && !message.startsWith("Expected")
    ? message
    : "Check the review decision.";
};

export type ReviewFieldErrors = Partial<Record<keyof DecideValues, string[]>>;

export const unchangedMessages = [
  "The request already holds an company_manager.",
  "The request holds another copy. Reload the request before you decide.",
  "This request holds a decision or another owner. Reload the request to read the check.",
  "This request holds a decision. Reload the request to read the check.",
] as const;

const unchangedMessageList: readonly string[] = unchangedMessages;

export const isUnchangedMessage = (message: string) =>
  unchangedMessageList.includes(message);

export interface ReviewBound {
  assignment: string;
  requestId: string;
}

export const checkReviewBound = (
  boundValues: ReviewBound,
  assignmentId: string,
  caseId: string
) =>
  boundValues.assignment !== assignmentId || boundValues.requestId !== caseId
    ? failure(
        "FORBIDDEN",
        "The active role or request changed. Reopen the request."
      )
    : null;

export type ReviewExtractResult =
  | { changed: true; ok: true }
  | { failure: OjtFailure; ok: false; unchanged: boolean };

const wrap = (result: Awaited<ReturnType<typeof claimReviewRequest>>) => {
  if (result.ok) {
    return { changed: true, ok: true } satisfies ReviewExtractResult;
  }

  return {
    failure: result.failure,
    ok: false,
    unchanged: isUnchangedMessage(result.failure.message),
  } satisfies ReviewExtractResult;
};

export const claimCompanyManagerReview = async (
  actor: Actor,
  caseId: string,
  boundValues: ClaimValues
) => {
  const boundFailure = checkReviewBound(
    boundValues,
    actor.assignmentId,
    caseId
  );

  if (boundFailure) {
    return { failure: boundFailure, ok: false, unchanged: false };
  }

  const parsed = Schema.decodeResult(claimSchema)(boundValues);

  if (Result.isFailure(parsed)) {
    return {
      failure: failure("VALIDATION", "Reopen the request."),
      ok: false,
      unchanged: false,
    };
  }

  return wrap(await claimReviewRequest({ actor, caseId }));
};

export const declareCompanyManagerConflict = async (
  actor: Actor,
  caseId: string,
  boundValues: ConflictValues
) => {
  const boundFailure = checkReviewBound(
    boundValues,
    actor.assignmentId,
    caseId
  );

  if (boundFailure) {
    return { failure: boundFailure, ok: false, unchanged: false };
  }

  const parsed = Schema.decodeResult(conflictSchema)(boundValues);

  if (Result.isFailure(parsed)) {
    return {
      failure: failure("VALIDATION", "Reopen the request."),
      ok: false,
      unchanged: false,
    };
  }

  return wrap(await declareConflict({ actor, caseId }));
};

export const decideCompanyManagerReview = async (
  actor: Actor,
  caseId: string,
  values: DecideValues
) => {
  const boundFailure = checkReviewBound(values, actor.assignmentId, caseId);

  if (boundFailure) {
    return { failure: boundFailure, ok: false, unchanged: false };
  }

  const parsed = Schema.decodeResult(decideSchema)(values);

  if (Result.isFailure(parsed)) {
    return {
      failure: failure("VALIDATION", decideFailureMessage(parsed.failure)),
      ok: false,
      unchanged: false,
    };
  }

  return wrap(
    await decideReviewRequest({
      actor,
      caseId,
      decision: parsed.success.decision,
      expectedRevision: Number(parsed.success.expectedRevision),
      reason: parsed.success.reason,
    })
  );
};
