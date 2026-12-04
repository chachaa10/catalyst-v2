import { z } from "zod";

import type { StatusTone } from "#lib/components/app/types.js";

import {
  clearanceTone,
  formatDate,
  formatDateRange,
  formatDuration,
  formatHoursTarget,
  narrativeTone,
  statusLabel,
  warTone,
} from "./format.js";
import type {
  AdviserClearanceRow,
  AdviserNarrativeRow,
  WarWeekRow,
} from "./views.js";

const reviewReturnSchema = z.string().regex(/^\/adviser\/reviews(?:[?#]|$)/u);

export const reviewKinds = ["all", "folders", "war", "narratives"] as const;

export type ReviewKind = (typeof reviewKinds)[number];

export type ReviewCaseKind = Exclude<ReviewKind, "all">;

export const reviewKindLabels: Record<ReviewKind, string> = {
  all: "All work",
  folders: "Initial folders",
  narratives: "Narrative Reports",
  war: "Signed WARs",
};

const kindOrder: readonly string[] = ["folders", "war", "narratives"];

export interface ReviewFilter {
  focus: string;
  kind: ReviewKind;
  search: string;
}

export interface ReviewItem {
  companyName: string | null;
  detail: string;

  focusId: string;
  href: string;
  id: string;
  kind: ReviewCaseKind;
  stateLabel: string;
  studentName: string;
  submittedAt: string | null;
  tone: StatusTone;
}

export interface ReviewQueueView {
  counts: Record<ReviewKind, number>;
  failures: string[];
  items: ReviewItem[];
  status: "empty" | "failed" | "no-match" | "ready";
  total: number;
}

export const emptyReviewFilter: ReviewFilter = {
  focus: "",
  kind: "all",
  search: "",
};

const reviewKindStrings: readonly string[] = reviewKinds;

const isReviewKind = (value: string | null): value is ReviewKind =>
  value !== null && reviewKindStrings.includes(value);

const isFocusId = (value: string) =>
  /^review-(?:folders|war|narratives)-.+/u.test(value);

export const focusIdOf = (item: ReviewItem) => item.focusId;

export const parseReviewFilter = (params: URLSearchParams) => {
  const kind = params.get("kind");
  const focus = (params.get("focus") ?? "").trim();

  return {
    focus: isFocusId(focus) ? focus : "",
    kind: isReviewKind(kind) ? kind : "all",
    search: (params.get("q") ?? "").trim(),
  };
};

export const reviewHref = (filter: ReviewFilter) => {
  const query = new URLSearchParams();

  if (filter.kind !== "all") {
    query.set("kind", filter.kind);
  }

  if (filter.search.length > 0) {
    query.set("q", filter.search);
  }

  const search = query.toString();
  const hash = isFocusId(filter.focus) ? `#${filter.focus}` : "";

  return search.length > 0
    ? `/adviser/reviews?${search}${hash}`
    : `/adviser/reviews${hash}`;
};

export const reviewCaseHref = (item: ReviewItem, filter: ReviewFilter) => {
  const back = reviewHref({ ...filter, focus: item.focusId });

  return `${item.href}?from=${encodeURIComponent(back)}`;
};

export const reviewReturnHref = (
  from: string | null | undefined,
  fallback: string
) => {
  const parsed = reviewReturnSchema.safeParse(from);

  return parsed.success ? parsed.data : fallback;
};

export const reviewBackLink = (
  from: string | null | undefined,
  fallback: { href: string; label: string }
) => {
  const href = reviewReturnHref(from, fallback.href);

  return href.startsWith("/adviser/reviews")
    ? { href, label: "Back to the review queue" }
    : fallback;
};

const folderItem = (row: AdviserClearanceRow) => ({
  companyName: row.companyName,
  detail: `Revision ${row.revision} · Sent ${formatDate(row.submittedAt)}`,
  focusId: `review-folders-${row.id}`,
  href: `/adviser/folders/${row.id}`,
  id: row.id,
  kind: "folders",
  stateLabel: statusLabel(row.state),
  studentName: row.studentName ?? "Student not named",
  submittedAt: row.submittedAt,
  tone: clearanceTone[row.state],
});

const warItem = (row: WarWeekRow) => ({
  companyName: null,
  detail: `Week ${row.weekNumber} · ${formatDateRange(row.weekStart, row.weekEnd)} · Sent ${formatDate(row.submittedAt)}`,
  focusId: `review-war-${row.id}`,
  href: `/adviser/war/${row.id}`,
  id: row.id,
  kind: "war",
  stateLabel: statusLabel(row.status),
  studentName: row.studentName,
  submittedAt: row.submittedAt,
  tone: warTone[row.status],
});

const narrativeHours = (row: AdviserNarrativeRow) =>
  row.recordedMinutes === null
    ? "Hours not recorded"
    : `Recorded ${formatDuration(row.recordedMinutes)} of ${formatHoursTarget(row.targetMinutes)}`;

const narrativeItem = (row: AdviserNarrativeRow) => ({
  companyName: row.companyName,
  detail: `Revision ${row.revision} · ${narrativeHours(row)} · Sent ${formatDate(row.submittedAt)}`,
  focusId: `review-narratives-${row.id}`,
  href: `/adviser/placements/${row.placementId}`,
  id: row.id,
  kind: "narratives",
  stateLabel: statusLabel(row.status),
  studentName: row.studentName,
  submittedAt: row.submittedAt,
  tone: narrativeTone[row.status],
});

const timeOf = (value: string | null) =>
  value === null ? Number.POSITIVE_INFINITY : Date.parse(value);

interface SortableReview {
  id: string;
  kind: string;
  studentName: string;
  submittedAt: string | null;
}

const compareRows = (left: SortableReview, right: SortableReview) => {
  const byTime = timeOf(left.submittedAt) - timeOf(right.submittedAt);

  if (Number.isFinite(byTime) && byTime !== 0) {
    return byTime;
  }

  if (timeOf(left.submittedAt) !== timeOf(right.submittedAt)) {
    return timeOf(left.submittedAt) < timeOf(right.submittedAt) ? -1 : 1;
  }

  const byKind = kindOrder.indexOf(left.kind) - kindOrder.indexOf(right.kind);

  if (byKind !== 0) {
    return byKind;
  }

  const byStudent = left.studentName.localeCompare(right.studentName);

  if (byStudent !== 0) {
    return byStudent;
  }

  return left.id.localeCompare(right.id);
};

export const mergeReviewQueue = (input: {
  folders: readonly AdviserClearanceRow[];
  narratives: readonly AdviserNarrativeRow[];
  war: readonly WarWeekRow[];
}) =>
  [
    ...input.folders.map(folderItem),
    ...input.war.map(warItem),
    ...input.narratives.map(narrativeItem),
  ].toSorted(compareRows);

export const countReviewKinds = (items: readonly ReviewItem[]) => ({
  all: items.length,
  folders: items.filter((item) => item.kind === "folders").length,
  narratives: items.filter((item) => item.kind === "narratives").length,
  war: items.filter((item) => item.kind === "war").length,
});

const matchesSearch = (item: ReviewItem, search: string) => {
  if (search.length === 0) {
    return true;
  }

  const needle = search.toLowerCase();

  const haystack = [item.studentName, item.companyName ?? ""]
    .join(" ")
    .toLowerCase();

  return haystack.includes(needle);
};

export const filterReviewQueue = (
  items: readonly ReviewItem[],
  filter: ReviewFilter
) =>
  items.filter(
    (item) =>
      (filter.kind === "all" || item.kind === filter.kind) &&
      matchesSearch(item, filter.search)
  );

export const reviewQueueView = (input: {
  failures: readonly string[];
  filter: ReviewFilter;
  items: readonly ReviewItem[];
}) => {
  const counts = countReviewKinds(input.items);
  const items = filterReviewQueue(input.items, input.filter);

  const status = () => {
    if (input.failures.length > 0) {
      return "failed";
    }

    if (input.items.length === 0) {
      return "empty";
    }

    if (items.length === 0) {
      return "no-match";
    }

    return "ready";
  };

  return {
    counts,
    failures: [...input.failures],
    items,
    status: status(),
    total: input.items.length,
  };
};
