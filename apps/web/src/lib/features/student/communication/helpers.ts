import type {
  InboxCategoryKey,
  InboxViewKey,
  NoticeFiltersData,
} from "./types.ts";

export interface InboxFilterState {
  category: InboxCategoryKey;
  q: string;
  view: InboxViewKey;
}

export const normalizeInboxView = (value: string | null | undefined) =>
  value === "unread" || value === "closed" || value === "all" ? value : "all";

export const normalizeInboxCategory = (value: string | null | undefined) =>
  value === "applications" || value === "ojt" || value === "support"
    ? value
    : "all";

export const inboxQuery = (filters: InboxFilterState) => {
  const params = new URLSearchParams();
  const view = filters.view === "all" ? "" : filters.view;

  if (view.length > 0) {
    params.set("view", view);
  }

  if (filters.category !== "all") {
    params.set("category", filters.category);
  }

  const q = filters.q.trim();

  if (q.length > 0) {
    params.set("q", q);
  }

  const text = params.toString();

  return text.length > 0 ? `?${text}` : "";
};

export const inboxHref = (
  filters: InboxFilterState,
  basePath = "/student/inbox"
) => `${basePath}${inboxQuery(filters)}`;

export const inboxThreadHref = (
  slug: string,
  filters: InboxFilterState,
  basePath = "/student/inbox"
) => `${basePath}/${encodeURIComponent(slug)}${inboxQuery(filters)}`;

export const inboxBaseHref = (filters: InboxFilterState) =>
  `/student/inbox${inboxQuery(filters)}`;

export const inboxViewHref = (
  basePath: string,
  filters: InboxFilterState,
  view: InboxViewKey
) => `${basePath}${inboxQuery({ ...filters, view })}`;

export const noticeFiltersHref = (
  filters: NoticeFiltersData,
  overrides: Partial<NoticeFiltersData> = {}
) => {
  const next = { ...filters, ...overrides };
  const params = new URLSearchParams();

  if (next.view === "unread") {
    params.set("view", "unread");
  }

  if (next.category !== null) {
    params.set("category", next.category);
  }

  const q = next.search.trim();

  if (q.length > 0) {
    params.set("q", q);
  }

  if (next.from.length > 0) {
    params.set("from", next.from);
  }

  if (next.to.length > 0) {
    params.set("to", next.to);
  }

  const text = params.toString();

  return text.length > 0
    ? `/student/notifications?${text}`
    : "/student/notifications";
};

export const noticeCategoryOptions = [
  { key: "account", label: "Account" },
  { key: "applications", label: "Applications" },
  { key: "external-internship", label: "External internship" },
  { key: "placement", label: "Placement" },
  { key: "requirements", label: "Requirements" },
  { key: "attendance", label: "Attendance" },
  { key: "weekly-reports", label: "Weekly reports" },
  { key: "completion", label: "Completion" },
  { key: "messages", label: "Messages" },
  { key: "announcements", label: "Announcements" },
  { key: "support", label: "Support" },
] as const;

export const inboxCategoryOptions = [
  { key: "all", label: "All categories" },
  { key: "applications", label: "Applications" },
  { key: "ojt", label: "My OJT" },
  { key: "support", label: "Support" },
] as const;

export const inboxViewOptions = [
  { key: "all", label: "All" },
  { key: "unread", label: "Unread" },
  { key: "closed", label: "Closed" },
] as const;

export const inboxCategoryLabel = (category: InboxCategoryKey) =>
  inboxCategoryOptions.find((option) => option.key === category)?.label ??
  "All categories";

export const roleLabel = (role: string | null | undefined) => {
  switch (role) {
    case "adviser": {
      return "Adviser";
    }

    case "admin": {
      return "School office";
    }

    case "auditor": {
      return "Company Auditor";
    }

    case "company_representative": {
      return "Company Representative";
    }

    case "student": {
      return "Student";
    }

    case null: {
      return "Participant";
    }

    case undefined: {
      return "Participant";
    }

    default: {
      return "Participant";
    }
  }
};

export const statusLabel = (status: string) => {
  if (status === "closed") {
    return "Closed";
  }

  if (status === "archived") {
    return "Archived";
  }

  return "Open";
};

export const statusTone = (status: string) => {
  if (status === "open") {
    return "active";
  }

  return "neutral";
};

export const participantSummary = (names: readonly string[]) =>
  names.length === 0 ? "Only you" : `With ${names.join(", ")}`;

export const formatFileSize = (bytes: number) => {
  if (!Number.isFinite(bytes) || bytes <= 0) {
    return "0 KB";
  }

  if (bytes >= 1024 * 1024) {
    return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
  }

  return `${Math.max(1, Math.round(bytes / 1024))} KB`;
};

export const newSendNonce = () => {
  if (typeof crypto !== "undefined" && "randomUUID" in crypto) {
    return crypto.randomUUID();
  }

  const random = Math.random()
    .toString(36)
    .replaceAll(/[^a-z0-9]/giu, "");

  return `nonce-${Date.now()}-${random}`;
};

export const clipPreview = (text: string, limit = 100) => {
  const compact = text.replaceAll(/\s+/gu, " ").trim();

  return compact.length <= limit ? compact : `${compact.slice(0, limit - 1)}…`;
};
