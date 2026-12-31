import { formatStatus } from "./format.ts";

export const buildOptions = (
  allLabel: string,
  values: readonly string[],
  allValue = ""
) => [
  { label: allLabel, value: allValue },
  ...values.map((value) => ({ label: formatStatus(value), value })),
];
