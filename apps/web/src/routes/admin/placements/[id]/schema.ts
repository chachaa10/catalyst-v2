import { z } from "zod";

const reason = z
  .string()
  .trim()
  .min(10, "The reason needs at least 10 characters.")
  .max(500, "The reason must not exceed 500 characters.");

export const endPlacementSchema = z.object({
  effectiveDate: z.string().trim().min(1, "Choose the effective date."),
  placementId: z.string().min(1),
  reason,
});

/** The handover needs a reason of 5 characters or more, and an adviser. */
export const movePlacementSchema = z.object({
  adviserId: z.string().trim().min(1, "Choose the new adviser."),
  placementId: z.string().min(1),
  reason: z
    .string()
    .trim()
    .min(5, "The reason needs at least 5 characters.")
    .max(500, "The reason must not exceed 500 characters."),
});

export const overrideCompletionSchema = z.object({
  placementId: z.string().min(1),
  reason,
});

export const reopenEvaluationSchema = z.object({
  evaluationId: z.string().min(1),
  reason,
});

export type EndPlacementForm = z.infer<typeof endPlacementSchema>;
export type MovePlacementForm = z.infer<typeof movePlacementSchema>;
export type OverrideCompletionForm = z.infer<typeof overrideCompletionSchema>;
export type ReopenEvaluationForm = z.infer<typeof reopenEvaluationSchema>;
