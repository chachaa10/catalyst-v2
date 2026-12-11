import type { Actor } from "@catalyst-v2/core/identity";
import { z } from "zod";

import {
  claimReviewRequest,
  decideReviewRequest,
  declareConflict,
} from "./auditor.server.js";
import type { OjtFailure } from "./result.server.js";

/**
 * Logic re-extracted from deleted route server files (UI removal audit).
 * Sources:
 *  - (auditor)/auditor/queue/[id]/+page.server.ts (actions)
 *  - (auditor)/auditor/queue/[id]/schema.ts (deleted with the route)
 *  - (auditor)/auditor/queue/[id]/review.ts isUnchangedMessage (deleted)
 *
 * The decide validation partially overlaps lib/ojt/review-decision.ts
 * (checkReviewDecision) and core recruitment contracts, but the bound
 * assignment/request check, the claim/conflict bound schemas, and the
 * unchanged-message -> 409 mapping existed only in the route layer.
 * The optimistic/reconcile helpers in review.ts and the query helpers in
 * review-query.ts / queue-query.ts were client UI state and are dead
 * with the UI (TRIVIAL-GLUE, not re-extracted).
 */

const failure = (code: OjtFailure["code"], message: string): OjtFailure => ({
  code,
  message,
});

export const reviewReasonMinLength = 10;
export const reviewReasonMaxLength = 2000;

const bound = {
  assignment: z.string().min(1, "Reopen the request."),
  requestId: z.string().min(1, "Reopen the request."),
};

const revisionMessage =
  "Reload the request. The decision needs the copy that waits for a check.";

export const claimSchema = z.object(bound);
export const conflictSchema = z.object(bound);

export const decideSchema = z
  .object({
    ...bound,
    decision: z.enum(
      ["approved", "returned", "rejected"],
      "Choose a review decision."
    ),
    expectedRevision: z
      .string()
      .regex(/^\d+$/u, revisionMessage)
      .refine(
        (value) => Number.isSafeInteger(Number(value)) && Number(value) > 0,
        revisionMessage
      ),
    reason: z
      .string()
      .trim()
      .max(
        reviewReasonMaxLength,
        `Keep the reason to ${reviewReasonMaxLength} characters.`
      ),
  })
  .check((context) => {
    if (
      context.value.decision !== "approved" &&
      context.value.reason.trim().length < reviewReasonMinLength
    ) {
      context.issues.push({
        code: "custom",
        input: context.value.reason,
        message: `Name the item to correct in ${reviewReasonMinLength} characters or more.`,
        path: ["reason"],
      });
    }
  });

export type ClaimValues = z.infer<typeof claimSchema>;
export type ConflictValues = z.infer<typeof conflictSchema>;
export type DecideValues = z.infer<typeof decideSchema>;
export type ReviewFieldErrors = Partial<Record<keyof DecideValues, string[]>>;

export const unchangedMessages = [
  "The request already holds an auditor.",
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

/** Binding guard from the route: assignment and requestId must match. */
export const checkReviewBound = (
  boundValues: ReviewBound,
  assignmentId: string,
  caseId: string
): OjtFailure | null =>
  boundValues.assignment !== assignmentId || boundValues.requestId !== caseId
    ? failure("FORBIDDEN", "The active role or request changed. Reopen the request.")
    : null;

export type ReviewExtractResult =
  | { changed: true; ok: true }
  | { failure: OjtFailure; ok: false; unchanged: boolean };

const wrap = (
  result: Awaited<ReturnType<typeof claimReviewRequest>>
): ReviewExtractResult => {
  if (result.ok) {
    return { changed: true, ok: true };
  }
  return {
    failure: result.failure,
    ok: false,
    unchanged: isUnchangedMessage(result.failure.message),
  };
};

export const claimAuditorReview = async (
  actor: Actor,
  caseId: string,
  boundValues: ClaimValues
): Promise<ReviewExtractResult> => {
  const boundFailure = checkReviewBound(boundValues, actor.assignmentId, caseId);
  if (boundFailure) {
    return { failure: boundFailure, ok: false, unchanged: false };
  }
  const parsed = claimSchema.safeParse(boundValues);
  if (!parsed.success) {
    return {
      failure: failure("VALIDATION", "Reopen the request."),
      ok: false,
      unchanged: false,
    };
  }
  return wrap(await claimReviewRequest({ actor, caseId }));
};

export const declareAuditorConflict = async (
  actor: Actor,
  caseId: string,
  boundValues: ConflictValues
): Promise<ReviewExtractResult> => {
  const boundFailure = checkReviewBound(boundValues, actor.assignmentId, caseId);
  if (boundFailure) {
    return { failure: boundFailure, ok: false, unchanged: false };
  }
  const parsed = conflictSchema.safeParse(boundValues);
  if (!parsed.success) {
    return {
      failure: failure("VALIDATION", "Reopen the request."),
      ok: false,
      unchanged: false,
    };
  }
  return wrap(await declareConflict({ actor, caseId }));
};

export const decideAuditorReview = async (
  actor: Actor,
  caseId: string,
  values: DecideValues
): Promise<ReviewExtractResult> => {
  const boundFailure = checkReviewBound(values, actor.assignmentId, caseId);
  if (boundFailure) {
    return { failure: boundFailure, ok: false, unchanged: false };
  }
  const parsed = decideSchema.safeParse(values);
  if (!parsed.success) {
    return {
      failure: failure(
        "VALIDATION",
        parsed.error.issues[0]?.message ?? "Check the review decision."
      ),
      ok: false,
      unchanged: false,
    };
  }
  return wrap(
    await decideReviewRequest({
      actor,
      caseId,
      decision: parsed.data.decision,
      expectedRevision: Number(parsed.data.expectedRevision),
      reason: parsed.data.reason,
    })
  );
};
