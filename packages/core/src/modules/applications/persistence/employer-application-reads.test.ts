import assert from "node:assert/strict";

import { describe, it } from "vite-plus/test";

import {
  attemptContextsFromRows,
  attemptPairsFor,
} from "./employer-application-reads";
import type { AttemptSummaryRow } from "./employer-application-reads";

describe("application attempt context batching", () => {
  it("groups attempts by student and posting while keeping ordering and content", () => {
    const firstDate = new Date("2027-01-01T00:00:00.000Z");
    const secondDate = new Date("2027-01-02T00:00:00.000Z");

    const pairRows: readonly AttemptSummaryRow[] = [
      {
        appliedAt: firstDate,
        decidedAt: null,
        id: 1n,
        rejectionReason: null,
        slug: "a-first",
        status: "withdrawn",
        withdrawalReason: "First attempt withdrawn.",
      },
      {
        appliedAt: secondDate,
        decidedAt: null,
        id: 3n,
        rejectionReason: null,
        slug: "a-second",
        status: "submitted",
        withdrawalReason: null,
      },
    ];

    const otherStudentRows: readonly AttemptSummaryRow[] = [
      {
        appliedAt: secondDate,
        decidedAt: null,
        id: 4n,
        rejectionReason: null,
        slug: "other-student",
        status: "withdrawn",
        withdrawalReason: "Another student withdrew.",
      },
    ];

    const otherPostingRows: readonly AttemptSummaryRow[] = [
      {
        appliedAt: firstDate,
        decidedAt: null,
        id: 2n,
        rejectionReason: null,
        slug: "other-posting",
        status: "submitted",
        withdrawalReason: null,
      },
    ];

    const contexts = attemptContextsFromRows(
      [
        { posting: { id: 1n }, slug: "a-second", studentId: 10n },
        { posting: { id: 1n }, slug: "other-student", studentId: 11n },
        { slug: "missing", studentId: 12n },
        { postingId: 1n, slug: "a-first", studentId: 10n },
        { posting: { id: 2n }, slug: "other-posting", studentId: 10n },
      ],
      new Map([
        ["1:10", pairRows],
        ["1:11", otherStudentRows],
        ["2:10", otherPostingRows],
      ])
    );

    assert.deepEqual(contexts.get("a-first"), {
      attemptNumber: 1,
      previousAttempts: [],
    });
    assert.deepEqual(contexts.get("other-posting"), {
      attemptNumber: 1,
      previousAttempts: [],
    });
    assert.deepEqual(contexts.get("other-student"), {
      attemptNumber: 1,
      previousAttempts: [],
    });
    assert.deepEqual(contexts.get("a-second"), {
      attemptNumber: 2,
      previousAttempts: [
        {
          applicationId: "a-first",
          attemptNumber: 1,
          decidedAt: null,
          outcome: "withdrawn",
          rejectionReason: null,
          submittedAt: "2027-01-01T00:00:00.000Z",
          withdrawalReason: "First attempt withdrawn.",
        },
      ],
    });
    assert.deepEqual(contexts.get("missing"), {
      attemptNumber: 1,
      previousAttempts: [],
    });
  });

  it("skips pairs for empty and postingless records", () => {
    assert.deepEqual(attemptPairsFor([]), []);
    assert.deepEqual(
      attemptPairsFor([{ slug: "missing-posting", studentId: 1n }]),
      []
    );
    assert.deepEqual(
      attemptPairsFor([
        { posting: { id: 1n }, slug: "one", studentId: 10n },
        { posting: { id: 1n }, slug: "two", studentId: 10n },
        { posting: { id: 2n }, slug: "three", studentId: 10n },
      ]),
      [
        { postingId: 1n, studentId: 10n },
        { postingId: 2n, studentId: 10n },
      ]
    );
    assert.equal(attemptContextsFromRows([], new Map()).size, 0);
  });
});
