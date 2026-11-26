/**
 * The reasoned Admin actions.
 * A row that the retention job has not archived stays open. The release
 * retired the completion override and the evaluation reopen.
 */
export const overrideActionKeys = [
  "placement.end",
  "case.reopen",
  "company.suspend",
  "account.deactivate",
] as const;

export type OverrideActionKey = (typeof overrideActionKeys)[number];
