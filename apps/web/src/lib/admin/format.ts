const statusLabels = new Map(
  Object.entries({
    active: "Active",
    approved: "Approved",
    archived: "Archived",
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

export const statusTone = (status: string) => {
  switch (status) {
    case "active":
    case "approved":
    case "completed":
    case "success":
    case "verified": {
      return "active";
    }

    case "pending":
    case "submitted":
    case "open":
    case "planned":
    case "draft": {
      return "pending";
    }

    case "denied":
    case "failure":
    case "rejected":
    case "suspended":
    case "revoked":
    case "ended":
    case "expired":
    case "returned": {
      return "suspended";
    }

    default: {
      return "closed";
    }
  }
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

export const formatMinutes = (minutes: number | null | undefined) => {
  if (minutes === null || minutes === undefined) {
    return "Not recorded";
  }

  const hours = Math.round((minutes / 60) * 10) / 10;

  return `${Number.isInteger(hours) ? hours : hours.toFixed(1)} h`;
};

export const formatHours = (minutes: number | null | undefined) => {
  if (minutes === null || minutes === undefined) {
    return "Not set";
  }

  const hours = Math.round(minutes / 60);

  return `${hours} h`;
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
