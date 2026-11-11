export type CompanyStatus = "pending" | "approved" | "rejected" | "suspended";
export type MembershipStatus = "pending" | "active" | "revoked";
export type MoaStatus = "pending" | "active" | "expired" | "rejected";

export type CompanyDecision = "approve" | "reject" | "suspend" | "reinstate";
export type MembershipDecision = "approve" | "revoke";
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

export const membershipTransition = (
  from: MembershipStatus,
  decision: MembershipDecision
): MembershipStatus | null => {
  if (decision === "approve" && from === "pending") {
    return "active";
  }
  if (decision === "revoke" && (from === "pending" || from === "active")) {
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
  decision === "revoke" ||
  decision === "reinstate";
