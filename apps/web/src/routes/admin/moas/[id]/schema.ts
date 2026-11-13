import { z } from "zod";

export const decideMoaSchema = z.object({
  decision: z.enum(["approve", "reject"], "Select a decision."),
  reason: z.string().trim().max(500).default(""),
});

export type DecideMoaInput = z.infer<typeof decideMoaSchema>;
