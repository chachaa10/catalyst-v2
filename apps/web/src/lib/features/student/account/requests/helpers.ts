import type {
  PlacementChangeType,
  RequestKind,
  RequestStatusFilter,
} from "@catalyst-v2/core/requests";

export interface RequestFilters {
  kind: RequestKind | "all";
  status: RequestStatusFilter;
}

export const requestKindFilterOptions = [
  { label: "All types", value: "all" },
  { label: "Placement changes", value: "placement_change" },
  { label: "Account corrections", value: "account_correction" },
  { label: "Privacy requests", value: "privacy" },
  { label: "Confidential concerns", value: "concern" },
] as const;

export const requestStatusTabOptions = [
  { key: "all", label: "All" },
  { key: "open", label: "Open" },
  { key: "closed", label: "Closed" },
] as const;

const requestFilterParams = (filters: RequestFilters) => {
  const params = new URLSearchParams();

  if (filters.kind !== "all") {
    params.set("type", filters.kind);
  }

  if (filters.status !== "all") {
    params.set("status", filters.status);
  }

  return params;
};

export const requestFiltersQuery = (filters: RequestFilters) =>
  requestFilterParams(filters).toString();

export const requestFiltersHref = (
  filters: RequestFilters,
  overrides: Partial<RequestFilters> = {}
) => {
  const text = requestFiltersQuery({ ...filters, ...overrides });

  return text.length > 0 ? `/student/requests?${text}` : "/student/requests";
};

export const requestDetailHref = (
  detailHref: string,
  filters: RequestFilters
) => {
  if (!detailHref.startsWith("/student/requests/")) {
    return detailHref;
  }

  const text = requestFiltersQuery(filters);

  if (text.length === 0) {
    return detailHref;
  }

  const separator = detailHref.includes("?") ? "&" : "?";

  return `${detailHref}${separator}${text}`;
};

export const requestStatusTone = (kind: RequestKind, status: string) => {
  if (kind === "concern") {
    if (status === "resolved") {
      return "success";
    }

    if (status === "dismissed") {
      return "danger";
    }

    return "attention";
  }

  if (status === "approved" || status === "fulfilled") {
    return "success";
  }

  if (status === "rejected") {
    return "danger";
  }

  if (status === "pending" || status === "under_review") {
    return "attention";
  }

  return "neutral";
};

export const placementTypeOptions: readonly {
  label: string;
  value: PlacementChangeType;
}[] = [
  { label: "Cancellation (before deployment)", value: "cancellation" },
  { label: "Termination (after deployment)", value: "termination" },
  { label: "Transfer to a replacement company", value: "transfer" },
  { label: "Detail correction", value: "detail_correction" },
];

export const placementReasonOptions = [
  { label: "Schedule conflict", value: "schedule_conflict" },
  { label: "Health or safety", value: "health_or_safety" },
  { label: "Tasks do not match the placement", value: "task_mismatch" },
  { label: "Commute or relocation", value: "commute_or_relocation" },
  { label: "Personal or family reason", value: "personal_or_family" },
  { label: "Other reason", value: "other" },
] as const;

export const replacementReadinessOptions = [
  { label: "Not started yet", value: "not_started" },
  { label: "Searching for a host company", value: "searching" },
  { label: "Host company identified", value: "identified" },
  { label: "Acceptance or agreement in progress", value: "in_progress" },
] as const;

export const placementReasonLabelOf = (value: string | null) => {
  if (value === null) {
    return "Not set";
  }

  return (
    placementReasonOptions.find((option) => option.value === value)?.label ??
    value
  );
};

export const replacementReadinessLabelOf = (value: string | null) => {
  if (value === null) {
    return "Not set";
  }

  return (
    replacementReadinessOptions.find((option) => option.value === value)
      ?.label ?? value
  );
};

const placementStatusLabels = {
  active: "Active",
  cancelled: "Cancelled",
  completed: "Completed",
  inactive: "Paused",
  pending_completion_review: "Pending completion review",
  pending_deployment: "Pending deployment",
  pending_requirements: "Pending requirements",
  terminated: "Terminated",
} satisfies Record<string, string>;

const labelFor = (labels: Record<string, string>, key: string) => labels[key];

export const placementPlacementStatusLabel = (status: string) =>
  labelFor(placementStatusLabels, status) ?? status;

export const displayText = (value: string | null | undefined) => {
  const text = value?.trim() ?? "";

  return text.length > 0 ? text : "Not set";
};

export const formatFileSize = (bytes: number) => {
  if (!Number.isFinite(bytes) || bytes <= 0) {
    return "0 KB";
  }

  if (bytes < 1024 * 1024) {
    return `${Math.max(1, Math.round(bytes / 1024))} KB`;
  }

  const value = Math.round((bytes / (1024 * 1024)) * 10) / 10;

  return `${Number.isInteger(value) ? String(value) : value.toFixed(1)} MB`;
};

export const textOption = (
  value: string | boolean | undefined,
  fallback = ""
) =>
  value === true || value === false || value === undefined ? fallback : value;

export const booleanOption = (
  value: string | boolean | undefined,
  fallback = false
) => (value === true || value === false ? value : fallback);
