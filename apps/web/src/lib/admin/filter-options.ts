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

/**
 * Build the options of a filter select.
 * The first option clears the filter and submits an empty value.
 */
export const buildOptions = (
  allLabel: string,
  values: readonly string[],
  allValue = ""
): FilterSelectOption[] => [
  { label: allLabel, value: allValue },
  ...values.map((value) => ({ label: formatStatus(value), value })),
];
