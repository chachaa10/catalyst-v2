export type VerificationStatus =
  | "draft"
  | "submitted"
  | "approved"
  | "rejected"
  | "closed_unapproved";

export const canReopenCase = (status: VerificationStatus) =>
  status === "rejected";

export const canAssignCase = (status: VerificationStatus) =>
  status === "submitted";

export const isUndecidedCase = (status: VerificationStatus) =>
  status === "draft" || status === "submitted";

export const caseAgeDays = (startedAt: Date, now: Date = new Date()) =>
  Math.max(0, Math.floor((now.getTime() - startedAt.getTime()) / 86_400_000));
