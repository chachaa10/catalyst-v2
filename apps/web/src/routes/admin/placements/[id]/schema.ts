import { z } from "zod";

const reasonField = (label: string) =>
  z.string().trim().min(1, `Enter a ${label}.`).max(500);

export const endPlacementSchema = z.object({
  reason: reasonField("reason for ending"),
});

export const overrideCompletionSchema = z.object({
  reason: reasonField("reason for overriding"),
});

export const reopenEvaluationSchema = z.object({
  evaluationId: z.string().trim().min(1, "Select an evaluation."),
  reason: reasonField("reason for reopening"),
});

export type EndPlacementInput = z.infer<typeof endPlacementSchema>;
export type OverrideCompletionInput = z.infer<typeof overrideCompletionSchema>;
export type ReopenEvaluationInput = z.infer<typeof reopenEvaluationSchema>;
