const humanize = (value: string) => {
  const spaced = value.replaceAll(/[_-]+/gu, " ").trim().toLowerCase();

  if (spaced.length === 0) {
    return value;
  }

  return `${spaced.charAt(0).toUpperCase()}${spaced.slice(1)}`;
};

export const evidenceStatusLabels = new Map([
  ["awaiting_evidence", "Awaiting evidence"],
  ["correction_review", "Correction under review"],
  ["correction_window", "Correction window"],
  ["current", "Current"],
  ["grace_period", "Renewal grace period"],
  ["optional", "Optional"],
  ["restricted", "Restricted"],
  ["under_review", "Under review"],
]);

export const evidenceStatusLabel = (value: string) =>
  evidenceStatusLabels.get(value) ?? humanize(value);

export const evidenceApplicabilityLabels = new Map([
  ["all", "All companies"],
  ["existing_company", "Existing companies"],
  ["new_application", "New applications"],
]);

export const evidenceApplicabilityLabel = (value: string) =>
  evidenceApplicabilityLabels.get(value) ?? humanize(value);

const evidenceFormatLabels = new Map([
  ["JPEG", "JPEG"],
  ["PNG", "PNG"],
  ["JPEG,PNG", "JPEG and PNG"],
]);

export const evidenceFormatLabel = (formats: string) =>
  evidenceFormatLabels.get(formats) ??
  formats
    .split(",")
    .map((format) => format.trim())
    .filter(Boolean)
    .join(", ");

export const evidenceFormatOptions = [
  { label: "JPEG", value: "JPEG" },
  { label: "PNG", value: "PNG" },
  { label: "JPEG and PNG", value: "JPEG,PNG" },
];

export const evidenceApplicabilityOptions = [
  { label: "New applications", value: "new_application" },
  { label: "Existing companies", value: "existing_company" },
  { label: "All companies", value: "all" },
];

export const acceptForFormats = (formats: string) =>
  formats
    .split(",")
    .map((format) => (format === "PNG" ? "image/png" : "image/jpeg"))
    .join(",");

export const companyOptionsFrom = (
  companies: readonly { id: string; name: string }[]
) => companies.map((company) => ({ label: company.name, value: company.id }));

export const ruleOptionsFrom = (
  rules: readonly { id: string; name: string; version: number }[]
) =>
  rules.map((rule) => ({
    label: `${rule.name} version ${String(rule.version)}`,
    value: rule.id,
  }));

export const evidencePreviewHref = (
  base: string,
  reference: string,
  revision: number
) =>
  `${base}?${new URLSearchParams({
    reference,
    revision: String(revision),
  })}`;
