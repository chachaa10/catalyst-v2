import { formatStatus } from "./format.ts";

export interface FilterSelectOption {
  label: string;
  value: string;
}

export const archiveOptions: FilterSelectOption[] = [
  { label: "Active records", value: "active" },
  { label: "Archived", value: "archived" },
  { label: "All records", value: "all" },
];

export const buildOptions = (
  allLabel: string,
  values: readonly string[],
  allValue = ""
) => [
  { label: allLabel, value: allValue },
  ...values.map((value) => ({ label: formatStatus(value), value })),
];
