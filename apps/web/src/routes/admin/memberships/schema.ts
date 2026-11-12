import { z } from "zod";

export const decideMembershipSchema = z.object({
  decision: z.enum(["approve", "revoke"], "Select a decision."),
  membershipId: z.string().trim().min(1, "Select a membership."),
  reason: z.string().trim().max(500).default(""),
});

export type DecideMembershipInput = z.infer<typeof decideMembershipSchema>;
