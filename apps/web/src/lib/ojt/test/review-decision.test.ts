import { describe, expect, it } from "vite-plus/test";

import { checkReviewDecision } from "@/lib/ojt/review-decision";

const approve = () => ({
  answer: "approved",
  expectedRevision: "1",
  reason: "",
});

const returned = () => ({
  answer: "returned",
  expectedRevision: "2",
  reason: "The registration number does not match the record.",
});

describe("the review decision check", () => {
  it("accepts an approval that names the copy", () => {
    const check = checkReviewDecision(approve());

    expect(check.ok).toBeTruthy();
    expect(check.message).toBeNull();
    expect(check.values).toStrictEqual({
      answer: "approved",
      expectedRevision: 1,
      reason: "",
    });
  });

  it("asks for a reason when the auditor returns the request", () => {
    const check = checkReviewDecision({ ...returned(), reason: "short" });

    expect(check.ok).toBeFalsy();
    expect(check.fieldErrors["reason"]).toBe(
      "Name the item to correct in 10 characters or more."
    );
    expect(check.message).toBe(check.fieldErrors["reason"]);
  });

  it("reads an unknown answer as a return, so a broken form never approves", () => {
    const check = checkReviewDecision({
      answer: "approve",
      expectedRevision: "1",
      reason: "The sealed registration matches the company record.",
    });

    expect(check.ok).toBeTruthy();
    expect(check.values.answer).toBe("returned");
  });

  it("names the copy when the form carries no revision", () => {
    for (const expectedRevision of ["", "0", "-1", "1.5", "two", null]) {
      const check = checkReviewDecision({
        ...approve(),
        expectedRevision,
      });

      expect(check.ok, `revision ${String(expectedRevision)}`).toBeFalsy();
      expect(check.fieldErrors["expectedRevision"]).toBe(
        "Reload the request. The decision needs the copy that waits for a check."
      );
    }
  });

  it("reports the missing copy before the missing reason", () => {
    const check = checkReviewDecision({
      answer: "rejected",
      expectedRevision: "",
      reason: "",
    });

    expect(check.message).toBe(
      "Reload the request. The decision needs the copy that waits for a check."
    );
    expect(check.fieldErrors["reason"]).toBe(
      "Name the item to correct in 10 characters or more."
    );
  });
});
