import { z } from "zod";

export const verificationStatusSchema = z.enum([
  "draft",
  "submitted",
  "approved",
  "rejected",
  "closed_unapproved",
]);

export const caseListQuerySchema = z.object({
  search: z.string().max(120).default(""),
  status: verificationStatusSchema.optional(),
});

export const assignCaseSchema = z.object({
  auditorId: z.string().min(1),
  caseId: z.string().min(1),
});

export const reassignCaseSchema = z.object({
  auditorId: z.string().min(1),
  caseId: z.string().min(1),
  reason: z.string().min(1).max(2000),
});

export const reopenCaseSchema = z.object({
  caseId: z.string().min(1),
  reason: z.string().min(1).max(2000),
});

export type CaseListQuery = z.infer<typeof caseListQuerySchema>;
export type AssignCaseInput = z.infer<typeof assignCaseSchema>;
export type ReassignCaseInput = z.infer<typeof reassignCaseSchema>;
export type ReopenCaseInput = z.infer<typeof reopenCaseSchema>;
