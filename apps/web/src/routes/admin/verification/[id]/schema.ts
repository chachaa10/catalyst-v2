import { z } from "zod";

export const assignAuditorSchema = z.object({
  auditorId: z.string().trim().min(1, "Choose an auditor account."),
  mode: z.enum(["assign", "reassign"]),
  reason: z.string().trim().max(500),
});

export const reopenCaseSchema = z.object({
  reason: z.string().trim().min(1, "Enter a reason for reopening.").max(500),
});

export type AssignAuditorInput = z.infer<typeof assignAuditorSchema>;

export type ReopenCaseInput = z.infer<typeof reopenCaseSchema>;
