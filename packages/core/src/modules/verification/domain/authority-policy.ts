export const authorityFieldValues = [
  "authority",
  "address",
  "registeredName",
  "fullName",
  "jobTitle",
  "email",
] as const;

export type AuthorityField = (typeof authorityFieldValues)[number];

export const authorityFieldLimits: Record<AuthorityField, number> = {
  address: 500,
  authority: 0,
  email: 254,
  fullName: 150,
  jobTitle: 100,
  registeredName: 255,
};

export const authorityValueLimitFor = (field: string) => {
  const known = authorityFieldValues.find((value) => value === field);

  return known === undefined ? 0 : authorityFieldLimits[known];
};
