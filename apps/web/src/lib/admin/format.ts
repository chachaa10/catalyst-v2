const statusLabels = new Map(
  Object.entries({
    active: "Active",
    approved: "Approved",
    closed: "Closed",
    completed: "Completed",
    deactivated: "Deactivated",
    denied: "Denied",
    draft: "Draft",
    ended: "Ended",
    expired: "Expired",
    failure: "Failed",
    none: "None",
    open: "Open",
    pending: "Pending",
    planned: "Planned",
    rejected: "Rejected",
    reopened: "Reopened",
    returned: "Returned",
    revoked: "Revoked",
    submitted: "Submitted",
    success: "Success",
    summer: "Mid Year",
    suspended: "Suspended",
    verified: "Verified",
  } as const)
);

export const formatStatus = (status: string) => {
  const normalized = status
    .replaceAll("_", " ")
    .replaceAll("-", " ")
    .replaceAll(".", " ");

  return (
    statusLabels.get(normalized) ??
    normalized.charAt(0).toUpperCase() + normalized.slice(1)
  );
};

const isDateOnly = (value: string | Date | null | undefined) =>
  /^\d{4}-\d{2}-\d{2}$/u.test(String(value));

export const formatDate = (value: string | Date | null | undefined) => {
  if (value === null || value === undefined || value === "") {
    return "Not set";
  }

  const date = value instanceof Date ? value : new Date(value);

  if (Number.isNaN(date.getTime())) {
    return "Not set";
  }

  return new Intl.DateTimeFormat("en-PH", {
    day: "numeric",
    month: "short",
    timeZone: isDateOnly(value) ? "UTC" : undefined,
    year: "numeric",
  }).format(date);
};

export const formatDateTime = (value: string | Date | null | undefined) => {
  if (value === null || value === undefined || value === "") {
    return "Not recorded";
  }

  const date = value instanceof Date ? value : new Date(value);

  if (Number.isNaN(date.getTime())) {
    return "Not recorded";
  }

  return new Intl.DateTimeFormat("en-PH", {
    day: "numeric",
    hour: "numeric",
    minute: "2-digit",
    month: "short",
    year: "numeric",
  }).format(date);
};

const successStatuses = new Set([
  "accepted",
  "active",
  "approved",
  "completed",
  "enrolled",
  "passed",
  "published",
  "success",
  "verified",
]);

const dangerStatuses = new Set([
  "deactivated",
  "denied",
  "failed",
  "failure",
  "rejected",
  "revoked",
  "suspended",
]);

const attentionStatuses = new Set([
  "expired",
  "pending",
  "pending activation",
  "planned",
  "submitted",
  "under review",
]);

export const toneForStatus = (status: string) => {
  const normalized = status
    .replaceAll("_", " ")
    .replaceAll("-", " ")
    .toLowerCase()
    .trim();

  if (successStatuses.has(normalized)) {
    return "success";
  }

  if (dangerStatuses.has(normalized)) {
    return "danger";
  }

  if (attentionStatuses.has(normalized)) {
    return "attention";
  }

  if (normalized === "open") {
    return "active";
  }

  return "neutral";
};

export const formatCount = (
  count: number,
  singular: string,
  plural = `${singular}s`
) => `${count} ${count === 1 ? singular : plural}`;

export const matchCount = (
  count: number,
  singular: string,
  plural = `${singular}s`
) =>
  `${formatCount(count, singular, plural)} ${count === 1 ? "matches" : "match"}.`;
