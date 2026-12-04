export const overrideActionKeys = [
  "placement.end",
  "case.reopen",
  "company.suspend",
  "account.deactivate",
] as const;

export type OverrideActionKey = (typeof overrideActionKeys)[number];
