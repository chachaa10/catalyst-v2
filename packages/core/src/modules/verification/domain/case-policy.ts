export type VerificationStatus =
  | "draft"
  | "submitted"
  | "approved"
  | "rejected"
  | "closed_unapproved";

export const canReopenCase = (status: VerificationStatus): boolean =>
  status === "rejected";

/** The admin assigns one auditor to a submitted case. */
export const canAssignCase = (status: VerificationStatus): boolean =>
  status === "submitted";

/** A case with no decision closes unapproved when the term ends. */
export const isUndecidedCase = (status: VerificationStatus): boolean =>
  status === "draft" || status === "submitted";

/** The whole days since the employer submitted the case. */
export const caseAgeDays = (startedAt: Date, now: Date = new Date()): number =>
  Math.max(0, Math.floor((now.getTime() - startedAt.getTime()) / 86_400_000));
