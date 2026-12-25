export type CompanyStatus = "pending" | "approved" | "rejected" | "suspended";

export type MembershipStatus = "pending" | "active" | "revoked";

export type MembershipDecision = "approve" | "reject" | "revoke";

export const resubmitTransition = (from: CompanyStatus) =>
  from === "rejected" ? "pending" : null;

export const membershipTransition = (
  from: MembershipStatus,
  decision: MembershipDecision
) => {
  if (decision === "approve" && from === "pending") {
    return "active";
  }

  if (decision === "reject" && from === "pending") {
    return "revoked";
  }

  if (decision === "revoke" && from === "active") {
    return "revoked";
  }

  return null;
};

export const needsReason = (decision: string) =>
  decision === "reject" || decision === "revoke";
