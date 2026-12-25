export const verificationRejectionCategories = [
  "False documents",
  "Unverifiable business",
  "Invalid authority",
  "School ineligibility",
  "Confirmed duplicate",
  "Suspected fraud",
  "Serious violation",
  "Other",
] as const;

export type VerificationRejectionCategory =
  (typeof verificationRejectionCategories)[number];

const clearanceCategories = new Set<string>([
  "False documents",
  "Suspected fraud",
  "Serious violation",
]);

export const isVerificationRejectionCategory = (
  value: string | undefined
): value is VerificationRejectionCategory =>
  verificationRejectionCategories.some((category) => category === value);

export const rejectionRequiresClearance = (category: string | undefined) =>
  clearanceCategories.has(category ?? "");
