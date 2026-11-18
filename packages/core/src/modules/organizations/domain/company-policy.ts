export type CompanyStatus = "pending" | "approved" | "rejected" | "suspended";
export type MembershipStatus = "pending" | "active" | "revoked";
export type MoaStatus = "pending" | "active" | "expired" | "rejected";

export type CompanyDecision = "approve" | "reject" | "suspend" | "reinstate";
export type MembershipDecision = "approve" | "reject" | "revoke";
export type MoaDecision = "approve" | "reject";

export const companyTransition = (
  from: CompanyStatus,
  decision: CompanyDecision
): CompanyStatus | null => {
  if (decision === "approve" && from === "pending") {
    return "approved";
  }
  if (decision === "reject" && from === "pending") {
    return "rejected";
  }
  if (decision === "suspend" && from === "approved") {
    return "suspended";
  }
  if (decision === "reinstate" && from === "suspended") {
    return "approved";
  }
  return null;
};

/** A rejected company returns to pending when the employer submits again. */
export const resubmitTransition = (from: CompanyStatus): CompanyStatus | null =>
  from === "rejected" ? "pending" : null;

/**
 * A rejected membership holds the revoked status.
 * The status set holds no separate rejected value.
 */
export const membershipTransition = (
  from: MembershipStatus,
  decision: MembershipDecision
): MembershipStatus | null => {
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

export const moaTransition = (
  from: MoaStatus,
  decision: MoaDecision
): MoaStatus | null => {
  if (decision === "approve" && from === "pending") {
    return "active";
  }
  if (decision === "reject" && from === "pending") {
    return "rejected";
  }
  return null;
};

export const needsReason = (decision: string): boolean =>
  decision === "reject" ||
  decision === "suspend" ||
  decision === "reinstate" ||
  decision === "revoke";
