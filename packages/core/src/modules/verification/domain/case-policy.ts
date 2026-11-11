export type VerificationStatus =
  | "draft"
  | "submitted"
  | "approved"
  | "rejected";

export const canReopenCase = (status: VerificationStatus): boolean =>
  status === "rejected";
