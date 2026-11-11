export const roles = [
  "student",
  "employer",
  "auditor",
  "adviser",
  "admin",
] as const;

export type Role = (typeof roles)[number];

export const scopeTypes = [
  "program",
  "company",
  "cohort",
  "section",
  "institution",
  "global",
] as const;

export type ScopeType = (typeof scopeTypes)[number];
