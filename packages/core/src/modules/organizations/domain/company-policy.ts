export type CompanyStatus = "pending" | "approved" | "rejected" | "suspended";

export type MembershipStatus = "pending" | "active" | "revoked";

export type MoaStatus = "pending" | "active" | "expired" | "rejected";

export type CompanyDecision = "approve" | "reject" | "suspend" | "reinstate";

export type MembershipDecision = "approve" | "reject" | "revoke";

export type MoaDecision = "approve" | "reject";

export const companyTransition = (
  from: CompanyStatus,
  decision: CompanyDecision
) => {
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

export const moaTransition = (from: MoaStatus, decision: MoaDecision) => {
  if (decision === "approve" && from === "pending") {
    return "active";
  }

  if (decision === "reject" && from === "pending") {
    return "rejected";
  }

  return null;
};

export const needsReason = (decision: string) =>
  decision === "reject" ||
  decision === "suspend" ||
  decision === "reinstate" ||
  decision === "revoke";
