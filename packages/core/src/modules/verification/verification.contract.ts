import { z } from "zod";

export const verificationStatusSchema = z.enum([
  "draft",
  "submitted",
  "approved",
  "rejected",
]);

export const caseListQuerySchema = z.object({
  search: z.string().max(120).default(""),
  status: verificationStatusSchema.optional(),
});

export const reopenCaseSchema = z.object({
  caseId: z.string().min(1),
  reason: z.string().min(1).max(2000),
});

export type CaseListQuery = z.infer<typeof caseListQuerySchema>;
export type ReopenCaseInput = z.infer<typeof reopenCaseSchema>;
