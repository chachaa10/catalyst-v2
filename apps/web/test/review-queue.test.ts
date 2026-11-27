/**
 * The adviser review queue. One list holds the initial folders, the signed
 * WARs, and the Narrative Reports that wait for the assigned adviser. The
 * filter lives in the URL, so a case keeps the queue state on the way back.
 */
import { describe, expect, it } from "vitest";

import {
  countReviewKinds,
  filterReviewQueue,
  mergeReviewQueue,
  parseReviewFilter,
  reviewBackLink,
  reviewCaseHref,
  reviewHref,
  reviewKindLabels,
  reviewKinds,
  reviewQueueView,
  reviewReturnHref,
} from "../src/lib/ojt/review-queue";
import type { ReviewItem } from "../src/lib/ojt/review-queue";
import type {
  AdviserClearanceRow,
  AdviserNarrativeRow,
  WarWeekRow,
} from "../src/lib/ojt/views";

const folder = (
  overrides: Partial<AdviserClearanceRow> = {}
): AdviserClearanceRow => ({
  companyName: "Northwind Systems Inc.",
  id: "folder-1",
  returnReason: null,
  revision: 1,
  route: "outside",
  state: "needs_review",
  studentName: "Ana Liza Reyes",
  submittedAt: "2026-11-10T02:00:00.000Z",
  ...overrides,
});

const war = (overrides: Partial<WarWeekRow> = {}): WarWeekRow => ({
  decidedAt: null,
  id: "war-1",
  returnReason: null,
  revision: 1,
  signedFile: null,
  status: "in_review",
  studentName: "Rico Bautista",
  submittedAt: "2026-11-12T02:00:00.000Z",
  totalMinutes: null,
  weekEnd: "2026-11-11",
  weekNumber: 1,
  weekStart: "2026-11-05",
  ...overrides,
});

const narrative = (
  overrides: Partial<AdviserNarrativeRow> = {}
): AdviserNarrativeRow => ({
  companyName: "Northwind Systems Inc.",
  decidedAt: null,
  file: {
    fileName: "report.pdf",
    href: "/adviser/files/doc-1",
    sizeBytes: 1024,
  },
  id: "narrative-1",
  placementId: "placement-1",
  recordedMinutes: 480,
  returnReason: null,
  revision: 2,
  status: "in_review",
  studentName: "Bea Navarro",
  submittedAt: "2026-11-14T02:00:00.000Z",
  targetMinutes: 600,
  ...overrides,
});

const sources = () => ({
  folders: [folder()],
  narratives: [narrative()],
  war: [war()],
});

describe("the review queue filter", () => {
  it("names the four filters in order", () => {
    expect(reviewKinds).toEqual(["all", "folders", "war", "narratives"]);
    expect(reviewKindLabels.folders).toBe("Initial folders");
    expect(reviewKindLabels.war).toBe("Signed WARs");
    expect(reviewKindLabels.narratives).toBe("Narrative Reports");
  });

  it("reads the kind, the search text, and the returning row", () => {
    const params = new URLSearchParams(
      "kind=narratives&q=%20bea%20&focus=review-narratives-narrative-1"
    );
    expect(parseReviewFilter(params)).toEqual({
      focus: "review-narratives-narrative-1",
      kind: "narratives",
      search: "bea",
    });
  });

  it("falls back to every case for an unknown kind", () => {
    expect(parseReviewFilter(new URLSearchParams("kind=hours")).kind).toBe(
      "all"
    );
    expect(parseReviewFilter(new URLSearchParams("")).kind).toBe("all");
  });

  it("drops a returning row that names no queue row", () => {
    expect(
      parseReviewFilter(new URLSearchParams("focus=review-folders-nope")).focus
    ).toBe("review-folders-nope");
    expect(
      parseReviewFilter(new URLSearchParams("focus=delete-everything")).focus
    ).toBe("");
  });
});

describe("the review queue list", () => {
  it("holds one row for each kind, oldest sent first", () => {
    const rows = mergeReviewQueue(sources());
    expect(rows.map((row) => row.kind)).toEqual([
      "folders",
      "war",
      "narratives",
    ]);
    expect(rows.map((row) => row.focusId)).toEqual([
      "review-folders-folder-1",
      "review-war-war-1",
      "review-narratives-narrative-1",
    ]);
  });

  it("links each row to its own case screen", () => {
    const [folders, war_, narratives] = mergeReviewQueue(sources());
    expect(folders?.href).toBe("/adviser/folders/folder-1");
    expect(war_?.href).toBe("/adviser/war/war-1");
    expect(narratives?.href).toBe("/adviser/placements/placement-1");
  });

  it("names the student, the host, and the waiting copy", () => {
    const [folders, war_, narratives] = mergeReviewQueue(sources());
    expect(folders?.studentName).toBe("Ana Liza Reyes");
    expect(folders?.companyName).toBe("Northwind Systems Inc.");
    expect(folders?.detail).toContain("Revision 1");
    expect(war_?.companyName).toBeNull();
    expect(war_?.detail).toContain("Week 1");
    expect(narratives?.detail).toContain("Revision 2");
    expect(narratives?.detail).toContain("8 h of 10 h");
    expect(narratives?.detail).toContain("Sent");

    // A report with no recorded week names that fact in words.
    const [empty] = mergeReviewQueue({
      folders: [],
      narratives: [narrative({ recordedMinutes: null, targetMinutes: null })],
      war: [],
    });
    expect(empty?.detail).toContain("Hours not recorded");
    expect(empty?.detail).not.toContain("Not recorded of");
  });

  it("keeps the case state and its tone", () => {
    const [folders, war_, narratives] = mergeReviewQueue(sources());
    expect(folders?.stateLabel).toBe("Waiting for the adviser");
    expect(war_?.stateLabel).toBe("In review");
    expect(narratives?.stateLabel).toBe("In review");
    expect(folders?.tone).toBe("warning");
  });

  it("puts a row with no send time last", () => {
    // A signed week can arrive without a send time. A folder always has one.
    const rows = mergeReviewQueue({
      folders: [folder()],
      narratives: [],
      war: [war({ submittedAt: null })],
    });
    expect(rows.map((row) => row.kind)).toEqual(["folders", "war"]);
  });

  it("breaks a tie by kind, then student, then id", () => {
    const rows = mergeReviewQueue({
      folders: [folder({ id: "b" }), folder({ id: "a" })],
      narratives: [],
      war: [],
    });
    expect(rows.map((row) => row.id)).toEqual(["a", "b"]);
  });
});

describe("the review queue counts and filter", () => {
  it("counts every kind and the whole list", () => {
    const counts = countReviewKinds(mergeReviewQueue(sources()));
    expect(counts).toEqual({ all: 3, folders: 1, narratives: 1, war: 1 });
  });

  it("filters to one kind and keeps the sent order", () => {
    const rows = mergeReviewQueue({
      folders: [folder(), folder({ id: "folder-2", studentName: "Zoe Cruz" })],
      narratives: [narrative()],
      war: [war()],
    });
    expect(
      filterReviewQueue(rows, { focus: "", kind: "folders", search: "" })
    ).toHaveLength(2);
    expect(
      filterReviewQueue(rows, {
        focus: "",
        kind: "folders",
        search: "zoe",
      }).map((row) => row.id)
    ).toEqual(["folder-2"]);
  });

  it("matches the student name and the host name, whatever the case", () => {
    const rows = mergeReviewQueue(sources());
    expect(
      filterReviewQueue(rows, { focus: "", kind: "all", search: "RICo" }).map(
        (row) => row.kind
      )
    ).toEqual(["war"]);
    expect(
      filterReviewQueue(rows, {
        focus: "",
        kind: "all",
        search: "northwind",
      }).map((row) => row.kind)
    ).toEqual(["folders", "narratives"]);
  });
});

describe("the review queue links", () => {
  it("builds the queue address with the filter and the returning row", () => {
    expect(reviewHref({ focus: "", kind: "all", search: "" })).toBe(
      "/adviser/reviews"
    );
    expect(reviewHref({ focus: "", kind: "war", search: "" })).toBe(
      "/adviser/reviews?kind=war"
    );
    expect(reviewHref({ focus: "", kind: "all", search: "ana reyes" })).toBe(
      "/adviser/reviews?q=ana+reyes"
    );
    expect(
      reviewHref({ focus: "", kind: "folders", search: "ana reyes" })
    ).toBe("/adviser/reviews?kind=folders&q=ana+reyes");
    expect(
      reviewHref({
        focus: "review-folders-folder-1",
        kind: "folders",
        search: "",
      })
    ).toBe("/adviser/reviews?kind=folders#review-folders-folder-1");
  });

  it("sends the queue state to the case screen", () => {
    const filter = { focus: "", kind: "war" as const, search: "rico" };
    const [row] = filterReviewQueue(
      mergeReviewQueue({ folders: [], narratives: [], war: [war()] }),
      filter
    );
    expect(row).toBeDefined();
    const href = reviewCaseHref(row as ReviewItem, filter);
    expect(href.startsWith("/adviser/war/war-1?from=")).toBe(true);
    const from = new URL(href, "http://local.test").searchParams.get("from");
    expect(from).toBe("/adviser/reviews?kind=war&q=rico#review-war-war-1");
  });

  it("labels the way back from a case", () => {
    const own = { href: "/adviser/war", label: "Back to the queue" };
    expect(
      reviewBackLink("/adviser/reviews?kind=war#review-war-war-1", own)
    ).toEqual({
      href: "/adviser/reviews?kind=war#review-war-war-1",
      label: "Back to the review queue",
    });
    expect(reviewBackLink("https://example.test/x", own)).toEqual(own);
    expect(reviewBackLink(null, own)).toEqual(own);
  });

  it("returns to the same queue state and refuses a foreign address", () => {
    expect(
      reviewReturnHref(
        "/adviser/reviews?kind=folders#review-folders-folder-1",
        "/adviser/placements"
      )
    ).toBe("/adviser/reviews?kind=folders#review-folders-folder-1");
    expect(reviewReturnHref("/adviser/reviews", "/adviser/placements")).toBe(
      "/adviser/reviews"
    );
    expect(
      reviewReturnHref(
        "https://example.test/adviser/reviews",
        "/adviser/placements"
      )
    ).toBe("/adviser/placements");
    expect(
      reviewReturnHref("//evil.test/adviser/reviews", "/adviser/war")
    ).toBe("/adviser/war");
    // A scheme that is not an own path cannot open the queue.
    const scheme = ["java", "script:alert(1)"].join("");
    expect(reviewReturnHref(scheme, "/adviser/war")).toBe("/adviser/war");
    expect(reviewReturnHref(null, "/adviser/war")).toBe("/adviser/war");
  });
});

describe("the review queue state", () => {
  const filter = { focus: "", kind: "all" as const, search: "" };

  it("tells an empty queue apart from a failed read", () => {
    expect(reviewQueueView({ failures: [], filter, items: [] }).status).toBe(
      "empty"
    );
    const failed = reviewQueueView({
      failures: ["The initial folders are not available."],
      filter,
      items: [],
    });
    expect(failed.status).toBe("failed");
    expect(failed.failures).toEqual(["The initial folders are not available."]);
  });

  it("never reports a failed read as an empty queue", () => {
    const failed = reviewQueueView({
      failures: ["The signed weekly reports are not available."],
      filter,
      items: [],
    });
    expect(failed.status).not.toBe("empty");
  });

  it("tells a filter with no match from an empty queue", () => {
    const items = mergeReviewQueue(sources());
    const view = reviewQueueView({
      failures: [],
      filter: { focus: "", kind: "all", search: "nobody" },
      items,
    });
    expect(view.status).toBe("no-match");
    expect(view.items).toEqual([]);
    // The counts keep the unfiltered totals, so the filters stay usable.
    expect(view.counts).toEqual({ all: 3, folders: 1, narratives: 1, war: 1 });
  });

  it("reports the ready queue with its rows and counts", () => {
    const view = reviewQueueView({
      failures: [],
      filter: { focus: "", kind: "war", search: "" },
      items: mergeReviewQueue(sources()),
    });
    expect(view.status).toBe("ready");
    expect(view.items.map((row) => row.kind)).toEqual(["war"]);
    expect(view.counts.all).toBe(3);
  });
});
