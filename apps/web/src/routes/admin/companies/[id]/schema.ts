import { z } from "zod";

export const decideCompanySchema = z.object({
  decision: z.enum(
    ["approve", "reject", "suspend", "reinstate"],
    "Select a decision."
  ),
  reason: z.string().trim().max(500).default(""),
});

export type DecideCompanyInput = z.infer<typeof decideCompanySchema>;
