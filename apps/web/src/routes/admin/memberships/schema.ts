import type { MembershipDecision } from "@catalyst-v2/core/organizations";
import { z } from "zod";

export const decideMembershipSchema = z.object({
  decision: z.enum(["approve", "reject", "revoke"], "Select a decision."),
  membershipId: z.string().trim().min(1, "Select a membership."),
  reason: z.string().trim().max(500).default(""),
});

export type DecideMembershipInput = z.infer<typeof decideMembershipSchema>;

/** One button on a membership row. A revoke or a reject needs a reason. */
export interface MembershipDecisionOption {
  danger: boolean;
  decision: MembershipDecision;
  label: string;
  reason: "none" | "required";
}

/**
 * A pending request waits for approve or reject.
 * An active membership holds access, so the only decision is a revoke.
 */
export const membershipDecisionOptions = (
  status: string
): MembershipDecisionOption[] => {
  if (status === "pending") {
    return [
      { danger: false, decision: "approve", label: "Approve", reason: "none" },
      { danger: true, decision: "reject", label: "Reject", reason: "required" },
    ];
  }
  if (status === "active") {
    return [
      { danger: true, decision: "revoke", label: "Revoke", reason: "required" },
    ];
  }
  return [];
};
