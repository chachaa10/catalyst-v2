import { z } from "zod";

export const placementStatusSchema = z.enum(["active", "completed", "ended"]);

export const placementListQuerySchema = z.object({
  search: z.string().max(120).default(""),
  status: placementStatusSchema.optional(),
});

export const endPlacementSchema = z.object({
  effectiveDate: z.string().min(1),
  placementId: z.string().min(1),
  reason: z.string().min(1).max(2000),
});

export const movePlacementSchema = z.object({
  adviserId: z.string().min(1),
  placementId: z.string().min(1),
  reason: z.string().min(1).max(2000),
});

export const reopenEvaluationSchema = z.object({
  evaluationId: z.string().min(1),
  reason: z.string().min(1).max(2000),
});

export const overrideCompletionSchema = z.object({
  placementId: z.string().min(1),
  reason: z.string().min(1).max(2000),
});

export type PlacementListQuery = z.infer<typeof placementListQuerySchema>;
export type EndPlacementInput = z.infer<typeof endPlacementSchema>;
export type MovePlacementInput = z.infer<typeof movePlacementSchema>;
export type ReopenEvaluationInput = z.infer<typeof reopenEvaluationSchema>;
export type OverrideCompletionInput = z.infer<typeof overrideCompletionSchema>;
