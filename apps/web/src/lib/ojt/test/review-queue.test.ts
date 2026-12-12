import { Schema } from "effect";
import { describe, expect, it } from "vitest";

import {
  countReviewKinds,
  filterReviewQueue,
  mergeReviewQueue as mergeQueueRows,
  parseReviewFilter,
  reviewBackLink,
  reviewCaseHref,
  reviewHref,
  reviewKindLabels,
  reviewKinds,
  reviewQueueView,
  reviewReturnHref,
} from "@/lib/ojt/review-queue";
import type { ReviewItem } from "@/lib/ojt/review-queue";
import type {
  AdviserClearanceRow,
  AdviserNarrativeRow,
  WarWeekRow,
} from "@/lib/ojt/views";

const reviewItemSchema = Schema.Struct({
    companyName: Schema.NullOr(Schema.String),
    detail: Schema.String,
    focusId: Schema.String,
    href: Schema.String,
    id: Schema.String,
    kind: Schema.Literals(["folders", "war", "narratives"]),
    stateLabel: Schema.String,
    studentName: Schema.String,
    submittedAt: Schema.NullOr(Schema.String),
    tone: Schema.Literals([
      "active",
      "attention",
      "danger",
      "neutral",
      "success",
      "warning",
    ]),
  }) satisfies Schema.Schema<ReviewItem>;

const mergeReviewQueue = (input: Parameters<typeof mergeQueueRows>[0]) =>
  [
    ...Schema.decodeUnknownSync(Schema.Array(reviewItemSchema))(
      mergeQueueRows(input)
    ),
  ] satisfies ReviewItem[];

const folder = (overrides: Partial<AdviserClearanceRow> = {}) =>
  ({
    companyName: "Northwind Systems Inc.",
    id: "folder-1",
    returnReason: null,
    revision: 1,
    route: "outside",
    state: "needs_review",
    studentName: "Ana Liza Reyes",
    submittedAt: "2026-11-10T02:00:00.000Z",
    ...overrides,
  }) satisfies AdviserClearanceRow;

const war = (overrides: Partial<WarWeekRow> = {}) =>
  ({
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
  }) satisfies WarWeekRow;

const narrative = (overrides: Partial<AdviserNarrativeRow> = {}) =>
  ({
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
  }) satisfies AdviserNarrativeRow;

const sources = () => ({
  folders: [folder()],
  narratives: [narrative()],
  war: [war()],
});

describe("the review queue filter", () => {
  it("names the four filters in order", () => {
    expect(reviewKinds).toStrictEqual(["all", "folders", "war", "narratives"]);
    expect(reviewKindLabels.folders).toBe("Initial folders");
    expect(reviewKindLabels.war).toBe("Signed WARs");
    expect(reviewKindLabels.narratives).toBe("Narrative Reports");
  });

  it("reads the kind, the search text, and the returning row", () => {
    const params = new URLSearchParams(
      "kind=narratives&q=%20bea%20&focus=review-narratives-narrative-1"
    );

    expect(parseReviewFilter(params)).toStrictEqual({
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

  it("keeps a returning row that names a review kind and drops other focus text", () => {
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
    expect(rows.map((row) => row.kind)).toStrictEqual([
      "folders",
      "war",
      "narratives",
    ]);
    expect(rows.map((row) => row.focusId)).toStrictEqual([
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
    expect({
      folderCompany: folders?.companyName,
      folderStudent: folders?.studentName,
      hasFolderRevision: folders?.detail.includes("Revision 1"),
      hasNarrativeHours: narratives?.detail.includes("8 h of 10 h"),
      hasNarrativeRevision: narratives?.detail.includes("Revision 2"),
      hasNarrativeSent: narratives?.detail.includes("Sent"),
      hasWarWeek: war_?.detail.includes("Week 1"),
      warCompany: war_?.companyName,
    }).toStrictEqual({
      folderCompany: "Northwind Systems Inc.",
      folderStudent: "Ana Liza Reyes",
      hasFolderRevision: true,
      hasNarrativeHours: true,
      hasNarrativeRevision: true,
      hasNarrativeSent: true,
      hasWarWeek: true,
      warCompany: null,
    });

    const [empty] = mergeReviewQueue({
      folders: [],
      narratives: [narrative({ recordedMinutes: null, targetMinutes: null })],
      war: [],
    });

    expect({
      hasHours: empty?.detail.includes("Hours not recorded"),
      hasBadText: empty?.detail.includes("Not recorded of"),
    }).toStrictEqual({ hasBadText: false, hasHours: true });
  });

  it("keeps the case state and its tone", () => {
    const [folders, war_, narratives] = mergeReviewQueue(sources());
    expect({
      folderState: folders?.stateLabel,
      folderTone: folders?.tone,
      narrativeState: narratives?.stateLabel,
      narrativeTone: narratives?.tone,
      warState: war_?.stateLabel,
      warTone: war_?.tone,
    }).toStrictEqual({
      folderState: "Waiting for the adviser",
      folderTone: "warning",
      narrativeState: "In review",
      narrativeTone: "warning",
      warState: "In review",
      warTone: "warning",
    });
  });

  it("puts a row with no send time last", () => {
    const rows = mergeReviewQueue({
      folders: [folder()],
      narratives: [],
      war: [war({ submittedAt: null })],
    });

    expect(rows.map((row) => row.kind)).toStrictEqual(["folders", "war"]);
  });

  it("breaks a tie by kind, then student, then id", () => {
    const submittedAt = "2026-11-10T02:00:00.000Z";

    const rows = mergeReviewQueue({
      folders: [
        folder({ id: "b", studentName: "Zoe Cruz", submittedAt }),
        folder({ id: "a", studentName: "Ana Liza Reyes", submittedAt }),
      ],
      narratives: [narrative({ id: "w", submittedAt })],
      war: [war({ id: "c", submittedAt })],
    });

    expect(rows.map((row) => ({ id: row.id, kind: row.kind }))).toStrictEqual([
      { id: "a", kind: "folders" },
      { id: "b", kind: "folders" },
      { id: "c", kind: "war" },
      { id: "w", kind: "narratives" },
    ]);
  });
});

describe("the review queue counts and filter", () => {
  it("counts every kind and the whole list", () => {
    const counts = countReviewKinds(mergeReviewQueue(sources()));
    expect(counts).toStrictEqual({ all: 3, folders: 1, narratives: 1, war: 1 });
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
    ).toStrictEqual(["folder-2"]);
  });

  it("matches the student name and the host name, whatever the case", () => {
    const rows = mergeReviewQueue(sources());
    expect(
      filterReviewQueue(rows, { focus: "", kind: "all", search: "RICo" }).map(
        (row) => row.kind
      )
    ).toStrictEqual(["war"]);
    expect(
      filterReviewQueue(rows, {
        focus: "",
        kind: "all",
        search: "northwind",
      }).map((row) => row.kind)
    ).toStrictEqual(["folders", "narratives"]);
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

    if (row === undefined) {
      throw new Error("The review queue has no row for the filter.");
    }

    const href = reviewCaseHref(row, filter);
    expect(href.startsWith("/adviser/war/war-1?from=")).toBeTruthy();
    const from = new URL(href, "http://local.test").searchParams.get("from");
    expect(from).toBe("/adviser/reviews?kind=war&q=rico#review-war-war-1");
  });

  it("labels the way back from a case", () => {
    const own = { href: "/adviser/war", label: "Back to the queue" };
    expect(
      reviewBackLink("/adviser/reviews?kind=war#review-war-war-1", own)
    ).toStrictEqual({
      href: "/adviser/reviews?kind=war#review-war-war-1",
      label: "Back to the review queue",
    });
    expect(reviewBackLink("https://example.test/x", own)).toStrictEqual(own);
    expect(reviewBackLink(null, own)).toStrictEqual(own);
  });

  it("returns to the same queue state and refuses a foreign address", () => {
    const scheme = ["java", "script:alert(1)"].join("");

    expect([
      reviewReturnHref(
        "/adviser/reviews?kind=folders#review-folders-folder-1",
        "/adviser/placements"
      ),
      reviewReturnHref("/adviser/reviews", "/adviser/placements"),
      reviewReturnHref(
        "https://example.test/adviser/reviews",
        "/adviser/placements"
      ),
      reviewReturnHref("//evil.test/adviser/reviews", "/adviser/war"),
      reviewReturnHref(scheme, "/adviser/war"),
      reviewReturnHref(null, "/adviser/war"),
    ]).toStrictEqual([
      "/adviser/reviews?kind=folders#review-folders-folder-1",
      "/adviser/reviews",
      "/adviser/placements",
      "/adviser/war",
      "/adviser/war",
      "/adviser/war",
    ]);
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
    expect(failed.failures).toStrictEqual([
      "The initial folders are not available.",
    ]);
  });

  it("tells a filter with no match from an empty queue", () => {
    const items = mergeReviewQueue(sources());

    const view = reviewQueueView({
      failures: [],
      filter: { focus: "", kind: "all", search: "nobody" },
      items,
    });

    expect(view.status).toBe("no-match");
    expect(view.items).toStrictEqual([]);

    expect(view.counts).toStrictEqual({
      all: 3,
      folders: 1,
      narratives: 1,
      war: 1,
    });
  });

  it("reports the ready queue with its rows and counts", () => {
    const view = reviewQueueView({
      failures: [],
      filter: { focus: "", kind: "war", search: "" },
      items: mergeReviewQueue(sources()),
    });

    expect(view.status).toBe("ready");
    expect(view.items.map((row) => row.kind)).toStrictEqual(["war"]);
    expect(view.counts.all).toBe(3);
  });
});
