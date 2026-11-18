/**
 * The six admin overrides from ADM-D-019.
 * An override row that the retention job has not archived stays open.
 */
export const overrideActionKeys = [
  "completion.override",
  "evaluation.reopen",
  "placement.end",
  "case.reopen",
  "company.suspend",
  "account.deactivate",
] as const;

export type OverrideActionKey = (typeof overrideActionKeys)[number];
