import { z } from "zod";

export const reopenCaseSchema = z.object({
  reason: z.string().trim().min(1, "Enter a reason for reopening.").max(500),
});

export type ReopenCaseInput = z.infer<typeof reopenCaseSchema>;
