import { z } from "zod";

/**
 * The forms on one review request. The same schema drives client validation,
 * the SvelteKit action, and the native post that works without JavaScript.
 * Business rules stay in the verification module.
 */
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
export type ReviewFormValues = ClaimValues | ConflictValues | DecideValues;

/** The field errors that a native post renders beside the fields. */
export type ReviewFieldErrors = Partial<Record<keyof DecideValues, string[]>>;
