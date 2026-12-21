import type { MembershipDecision } from "@catalyst-v2/core/organizations";
import { z } from "zod";

export const decideMembershipSchema = z.object({
  decision: z.enum(["approve", "reject", "revoke"], "Select a decision."),
  membershipId: z.string().trim().min(1, "Select a membership."),
  reason: z.string().trim().max(500).default(""),
});

export type DecideMembershipInput = z.infer<typeof decideMembershipSchema>;

export interface MembershipDecisionOption {
  danger: boolean;
  decision: MembershipDecision;
  label: string;
  reason: "none" | "required";
}

export const membershipDecisionOptions = (status: string) => {
  if (status === "pending") {
    return [
      { danger: false, decision: "approve", label: "Approve", reason: "none" },
      { danger: true, decision: "reject", label: "Reject", reason: "required" },
    ] satisfies MembershipDecisionOption[];
  }

  if (status === "active") {
    return [
      { danger: true, decision: "revoke", label: "Revoke", reason: "required" },
    ] satisfies MembershipDecisionOption[];
  }

  return [] satisfies MembershipDecisionOption[];
};
