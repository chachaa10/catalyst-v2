export const allowanceCategories = [
  "with_allowance",
  "without_allowance",
  "to_be_discussed",
] as const;

export type AllowanceCategory = (typeof allowanceCategories)[number];

export const allowanceCategoryLabels: Record<AllowanceCategory, string> = {
  with_allowance: "With allowance",
  without_allowance: "Without allowance",
  to_be_discussed: "To be discussed",
};

export interface CompanyLocationOption {
  address: string;
  id: string;
}

export interface PostingBranchView {
  address: string;
  accepting?: boolean;
  closedAt?: string | null;
  closeReason?: string | null;
  cutoff?: string;
  reached?: boolean;
  keptOpen?: boolean;
  id: string;
  locationId: string;
  target: number;
}

export interface PostingApplicationRequirement {
  instructions: string | null;
  key: string;
  label: string;
}

export const normalizeRequirementKey = (value: string) =>
  value
    .trim()
    .toLowerCase()
    .replaceAll(/[^a-z0-9]+/gu, "_")
    .replaceAll(/^_+|_+$/gu, "");

export const draftDate = "1970-01-01";

export const postingDateInManila = (now: Date) =>
  new Date(now.getTime() + 8 * 60 * 60 * 1000).toISOString().slice(0, 10);

export const postingDateOf = (date: Date) => date.toISOString().slice(0, 10);

export const isPostingDate = (value: string) => {
  if (!/^\d{4}-\d{2}-\d{2}$/u.test(value) || value <= draftDate) {
    return false;
  }

  const parsed = new Date(value);

  return Number.isFinite(parsed.getTime()) && postingDateOf(parsed) === value;
};

export const manilaPublicationTime = (value: string) =>
  /^\d{4}-\d{2}-\d{2}T(?:[01]\d|2[0-3]):[0-5]\d$/u.test(value) &&
  isPostingDate(value.slice(0, 10))
    ? new Date(`${value}:00+08:00`)
    : new Date(Number.NaN);
