import { describe, expect, it } from "vite-plus/test";

import {
  optionLabel,
  postingCapabilities,
  postingFormChanges,
  postingNextAction,
  postingStatusText,
  postingTakedownActive,
  postingTakedownDisplayed,
  takedownStatusText,
} from "./presentation.js";
import type { PostingComparable } from "./presentation.js";

const postingOf = (overrides = {}) => ({
  applicationCount: 0,
  status: "published",
  takedownStatus: null,
  ...overrides,
});

const comparableOf = (overrides: Partial<PostingComparable> = {}) =>
  ({
    applicationDeadline: "2026-06-01T00:00:00.000Z",
    conditions: null,
    description: "Build and test software applications with the team.",
    endsAt: "2026-08-01T00:00:00.000Z",
    location: "Manila",
    programCode: "BSIT",
    programId: "program-1",
    slots: 2,
    startsAt: "2026-06-15T00:00:00.000Z",
    title: "Software Intern",
    workMode: "onsite",
    ...overrides,
  }) satisfies PostingComparable;

describe("posting presentation labels", () => {
  it("uses core posting and takedown status labels", () => {
    expect(
      ["published", "closed", "draft"].map(postingStatusText)
    ).toStrictEqual(["Published", "Closed", "Draft"]);
    expect(takedownStatusText("pending_review")).toBe(
      "Awaiting Auditor review"
    );
    expect(takedownStatusText(null)).toBeNull();
  });

  it("reads option labels with a fallback", () => {
    const options = [
      { label: "Fraudulent recruitment", value: "fraudulent_recruitment" },
    ];

    expect(optionLabel(options, "fraudulent_recruitment")).toBe(
      "Fraudulent recruitment"
    );
    expect(optionLabel(options, null)).toBe("Not recorded");
    expect(optionLabel(options, "other")).toBe("other");
  });

  it("consumes the shared takedown-active predicate", () => {
    expect(
      ["taken_down", "pending_review", "returned"].map(postingTakedownActive)
    ).toStrictEqual([true, true, true]);
    expect(
      ["approved", "cleared", null].map((status) =>
        postingTakedownActive(status)
      )
    ).toStrictEqual([false, false, false]);
    expect(
      ["taken_down", "approved", "cleared", null].map((status) =>
        postingTakedownDisplayed(status)
      )
    ).toStrictEqual([true, true, false, false]);
  });
});

describe("posting capabilities", () => {
  it("lets a representative edit and close a normal published posting", () => {
    expect(postingCapabilities(postingOf())).toStrictEqual({
      canClose: true,
      canEdit: true,
      canPublish: false,
      canRequestReview: false,
      canTakeDown: true,
      takedownActive: false,
    });
  });

  it("locks editing once a normal posting has applications", () => {
    const capabilities = postingCapabilities(
      postingOf({ applicationCount: 1 })
    );

    expect(capabilities.canEdit).toBeFalsy();
    expect(capabilities.canClose).toBeTruthy();
  });

  it("requires review before republishing a taken-down posting", () => {
    expect(
      postingCapabilities(postingOf({ takedownStatus: "taken_down" }))
    ).toStrictEqual({
      canClose: false,
      canEdit: true,
      canPublish: false,
      canRequestReview: true,
      canTakeDown: false,
      takedownActive: true,
    });
  });

  it("lets a representative publish an approved or normal draft", () => {
    expect(
      postingCapabilities(postingOf({ status: "draft", takedownStatus: null }))
        .canPublish
    ).toBeTruthy();
    expect(
      postingCapabilities(
        postingOf({ status: "draft", takedownStatus: "approved" })
      ).canPublish
    ).toBeTruthy();
  });

  it("exposes takedown on a normal closed posting", () => {
    const capabilities = postingCapabilities(
      postingOf({ status: "closed", applicationCount: 2 })
    );

    expect(capabilities.canEdit).toBeFalsy();
    expect(capabilities.canTakeDown).toBeTruthy();
  });
});

describe("posting next action", () => {
  it("explains each active takedown state", () => {
    expect(postingNextAction("taken_down")).toBe(
      "Correct the posting and request Company Auditor review before republication."
    );
    expect(postingNextAction("pending_review")).toContain("reviewing");
    expect(postingNextAction("returned")).toContain("returned");
    expect(postingNextAction("approved")).toContain("Publish");
    expect(postingNextAction(null)).toBe("");
  });
});

describe("posting form changes", () => {
  it("reports only changed fields with before and after values", () => {
    const changes = postingFormChanges(
      comparableOf(),
      comparableOf({
        applicationDeadline: "2026-07-01T00:00:00.000Z",
        conditions: "Bring a laptop.",
        programCode: "BSCS",
        programId: "program-2",
        slots: 4,
        title: "Software Engineering Intern",
      })
    );

    expect(changes).toStrictEqual([
      {
        after: "Software Engineering Intern",
        before: "Software Intern",
        label: "Title",
      },
      { after: "BSCS", before: "BSIT", label: "Program" },
      { after: "4", before: "2", label: "Slots" },
      {
        after: "2026-07-01",
        before: "2026-06-01",
        label: "Application deadline",
      },
      {
        after: "Bring a laptop.",
        before: "Not set",
        label: "Conditions",
      },
    ]);
  });

  it("reports no changes when the values match", () => {
    expect(postingFormChanges(comparableOf(), comparableOf())).toStrictEqual(
      []
    );
  });
});
