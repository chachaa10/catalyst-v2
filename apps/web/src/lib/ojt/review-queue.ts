/**
 * The adviser review queue. One list holds the three kinds of work that wait
 * for the assigned adviser: the initial folders, the signed WARs, and the
 * Narrative Reports. The filter lives in the URL, so a case screen can send
 * the adviser back to the same filter, the same row, and the same focus.
 */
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

/** The filters, in the order that the queue shows them. */
export const reviewKinds = ["all", "folders", "war", "narratives"] as const;

export type ReviewKind = (typeof reviewKinds)[number];

/** One kind of case. The `all` filter is not a case. */
export type ReviewCaseKind = Exclude<ReviewKind, "all">;

export const reviewKindLabels: Record<ReviewKind, string> = {
  all: "All work",
  folders: "Initial folders",
  narratives: "Narrative Reports",
  war: "Signed WARs",
};

/** The queue order. The oldest copy waits the longest, so it comes first. */
const kindOrder: readonly ReviewCaseKind[] = ["folders", "war", "narratives"];

export interface ReviewFilter {
  /** The row that the queue focuses on arrival. Empty when no row returns. */
  focus: string;
  kind: ReviewKind;
  search: string;
}

export interface ReviewItem {
  companyName: string | null;
  detail: string;
  /** The row id, so the case screen can send the adviser back to this row. */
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

const isReviewKind = (value: string | null): value is ReviewKind =>
  value !== null && (reviewKinds as readonly string[]).includes(value);

/** A queue row id. Any other value cannot name a row. */
const isFocusId = (value: string): boolean =>
  /^review-(?:folders|war|narratives)-.+/u.test(value);

export const focusIdOf = (item: ReviewItem): string => item.focusId;

/** Read the filter from the address. Unknown values fall back to every case. */
export const parseReviewFilter = (params: URLSearchParams): ReviewFilter => {
  const kind = params.get("kind");
  const focus = (params.get("focus") ?? "").trim();

  return {
    focus: isFocusId(focus) ? focus : "",
    kind: isReviewKind(kind) ? kind : "all",
    search: (params.get("q") ?? "").trim(),
  };
};

/** The queue address for one filter. A returning row keeps its place. */
export const reviewHref = (filter: ReviewFilter): string => {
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

/** The case address, with the queue state that the case returns to. */
export const reviewCaseHref = (
  item: ReviewItem,
  filter: ReviewFilter
): string => {
  const back = reviewHref({ ...filter, focus: item.focusId });
  return `${item.href}?from=${encodeURIComponent(back)}`;
};

/**
 * The queue address that a case returns to. The screen accepts an own queue
 * address only. Any other value is refused, so a link cannot leave the role.
 */
export const reviewReturnHref = (
  from: string | null | undefined,
  fallback: string
): string => {
  if (typeof from !== "string") {
    return fallback;
  }
  if (!/^\/adviser\/reviews(?:[?#]|$)/u.test(from)) {
    return fallback;
  }
  return from;
};

/**
 * The way back from a case. A case opened from the queue returns to the same
 * filter and the same row. Any other case keeps its own route back.
 */
export const reviewBackLink = (
  from: string | null | undefined,
  fallback: { href: string; label: string }
): { href: string; label: string } => {
  const href = reviewReturnHref(from, fallback.href);
  return href.startsWith("/adviser/reviews")
    ? { href, label: "Back to the review queue" }
    : fallback;
};

const folderItem = (row: AdviserClearanceRow): ReviewItem => ({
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

const warItem = (row: WarWeekRow): ReviewItem => ({
  // A signed week names the student and the week, not the host.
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

/**
 * The hours line of a finished report. A report with no recorded week names
 * that fact, so the row never reads "recorded not recorded".
 */
const narrativeHours = (row: AdviserNarrativeRow): string =>
  row.recordedMinutes === null
    ? "Hours not recorded"
    : `Recorded ${formatDuration(row.recordedMinutes)} of ${formatHoursTarget(row.targetMinutes)}`;

const narrativeItem = (row: AdviserNarrativeRow): ReviewItem => ({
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

const timeOf = (value: string | null): number =>
  value === null ? Number.POSITIVE_INFINITY : Date.parse(value);

const compareRows = (left: ReviewItem, right: ReviewItem): number => {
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

/** One list from the three reads. The oldest copy comes first. */
export const mergeReviewQueue = (input: {
  folders: readonly AdviserClearanceRow[];
  narratives: readonly AdviserNarrativeRow[];
  war: readonly WarWeekRow[];
}): ReviewItem[] =>
  [
    ...input.folders.map(folderItem),
    ...input.war.map(warItem),
    ...input.narratives.map(narrativeItem),
  ].toSorted(compareRows);

export const countReviewKinds = (
  items: readonly ReviewItem[]
): Record<ReviewKind, number> => ({
  all: items.length,
  folders: items.filter((item) => item.kind === "folders").length,
  narratives: items.filter((item) => item.kind === "narratives").length,
  war: items.filter((item) => item.kind === "war").length,
});

const matchesSearch = (item: ReviewItem, search: string): boolean => {
  if (search.length === 0) {
    return true;
  }
  const needle = search.toLowerCase();
  const haystack = [item.studentName, item.companyName ?? ""]
    .join(" ")
    .toLowerCase();
  return haystack.includes(needle);
};

/** Apply the kind and the search text. The sent order stays. */
export const filterReviewQueue = (
  items: readonly ReviewItem[],
  filter: ReviewFilter
): ReviewItem[] =>
  items.filter(
    (item) =>
      (filter.kind === "all" || item.kind === filter.kind) &&
      matchesSearch(item, filter.search)
  );

/**
 * The state that the screen shows. A failed read is never an empty queue, and
 * an empty result keeps the unfiltered counts, so the filters stay usable.
 */
export const reviewQueueView = (input: {
  failures: readonly string[];
  filter: ReviewFilter;
  items: readonly ReviewItem[];
}): ReviewQueueView => {
  const counts = countReviewKinds(input.items);
  const items = filterReviewQueue(input.items, input.filter);
  const status = (): ReviewQueueView["status"] => {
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
