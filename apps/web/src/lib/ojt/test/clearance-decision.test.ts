import { describe, expect, it } from "vite-plus/test";

import {
  checkClearanceDecision,
  clearanceDecisionEffect,
  clearanceDecisionNotice,
  expectedRevisionOf,
} from "@/lib/ojt/clearance-decision";

const cleared = () => ({
  decision: "cleared",
  endsAt: "2027-03-01",
  expectedRevision: "1",
  reason: "",
  startsAt: "2026-12-01",
  supervisorName: "Rafael Dizon",
});

const returned = () => ({
  decision: "returned",
  endsAt: "",
  expectedRevision: "1",
  reason: "The MOA holds no attorney seal.",
  startsAt: "",
  supervisorName: "",
});

describe("the clearance decision check", () => {
  it("accepts a clear with the start date, the end date, and the supervisor", () => {
    const check = checkClearanceDecision(cleared());

    expect(check.ok).toBeTruthy();
    expect(check.fieldErrors).toStrictEqual({});
    expect(check.values.startsAt).toBe("2026-12-01");
    expect(check.values.endsAt).toBe("2027-03-01");
    expect(check.values.supervisorName).toBe("Rafael Dizon");
  });

  it("keeps every clear field error and the entered values", () => {
    const check = checkClearanceDecision({
      ...cleared(),
      endsAt: "",
      startsAt: "",
      supervisorName: " ",
    });

    expect(check.ok).toBeFalsy();
    expect(check.fieldErrors["startsAt"]).toBe("Enter the OJT start date.");
    expect(check.fieldErrors["endsAt"]).toBe("Enter the OJT end date.");
    expect(check.fieldErrors["supervisorName"]).toBe(
      "Enter the company supervisor name."
    );
    expect(check.values.startsAt).toBe("");
  });

  it("refuses an end date that does not follow the start date", () => {
    const check = checkClearanceDecision({
      ...cleared(),
      endsAt: "2026-11-01",
    });

    expect(check.ok).toBeFalsy();
    expect(check.fieldErrors["endsAt"]).toBe(
      "The end date must follow the start date."
    );

    const sameDay = checkClearanceDecision({
      ...cleared(),
      endsAt: "2026-12-01",
    });

    expect(sameDay.ok).toBeFalsy();
    expect(sameDay.fieldErrors["endsAt"]).toBe(
      "The end date must follow the start date."
    );
  });

  it("refuses a return reason that is shorter than the minimum", () => {
    const check = checkClearanceDecision({ ...returned(), reason: "No seal" });

    expect(check.ok).toBeFalsy();
    expect(check.fieldErrors["reason"]).toBe(
      "Name the item to correct in 10 characters or more."
    );
  });

  it("accepts a return that names the item, and needs no dates", () => {
    const check = checkClearanceDecision(returned());

    expect(check.ok).toBeTruthy();
    expect(check.values.reason).toBe("The MOA holds no attorney seal.");
    expect(check.values.startsAt).toBe("");
  });

  it("treats an unknown decision as a return, so no clear runs by accident", () => {
    const check = checkClearanceDecision({
      ...returned(),
      decision: "approve everything",
      reason: "short",
    });

    expect(check.ok).toBeFalsy();
    expect(check.values.decision).toBe("returned");
    expect(check.fieldErrors["reason"]).toBe(
      "Name the item to correct in 10 characters or more."
    );
  });

  it("refuses a decision that carries no copy revision", () => {
    const missing = checkClearanceDecision({
      ...cleared(),
      expectedRevision: undefined,
    });

    expect(missing.ok).toBeFalsy();
    expect(missing.fieldErrors["expectedRevision"]).toBe(
      "Reload the folder. The decision needs the copy that waits for a check."
    );

    const blank = checkClearanceDecision({
      ...cleared(),
      expectedRevision: "  ",
    });

    expect(blank.ok).toBeFalsy();
    expect(blank.fieldErrors["expectedRevision"]).toBe(
      "Reload the folder. The decision needs the copy that waits for a check."
    );
  });

  it("refuses a revision that is not a count", () => {
    for (const expectedRevision of ["one", "0", "-1", "1.5"]) {
      const check = checkClearanceDecision({ ...cleared(), expectedRevision });

      expect(check.ok, `revision ${expectedRevision}`).toBeFalsy();
      expect(check.fieldErrors["expectedRevision"]).toBe(
        "Reload the folder. The decision needs the copy that waits for a check."
      );
    }
  });

  it("keeps the revision on the valid path, for a clear and a return", () => {
    expect(checkClearanceDecision(cleared()).values.expectedRevision).toBe(1);
    expect(checkClearanceDecision(returned()).values.expectedRevision).toBe(1);

    const second = checkClearanceDecision({
      ...cleared(),
      expectedRevision: "2",
    });

    expect(second.ok).toBeTruthy();
    expect(second.values.expectedRevision).toBe(2);
  });

  it("reads the posted revision, and ignores a value that is not a count", () => {
    expect(expectedRevisionOf("3")).toBe(3);
    expect(expectedRevisionOf("")).toBeNull();
    expect(expectedRevisionOf("one")).toBeNull();
    expect(expectedRevisionOf(undefined)).toBeNull();
    expect(expectedRevisionOf("-1")).toBeNull();
  });

  it("reads the revision number that the screen already holds", () => {
    expect(expectedRevisionOf(2)).toBe(2);
    expect(expectedRevisionOf(0)).toBeNull();
    expect(expectedRevisionOf(-3)).toBeNull();
    expect(expectedRevisionOf(1.5)).toBeNull();
    expect(expectedRevisionOf(Number.NaN)).toBeNull();
  });
});

describe("the clearance decision effect", () => {
  it("names the student, the company, and the effect before a clear", () => {
    expect(
      clearanceDecisionEffect({
        companyName: "Northwind Systems Inc.",
        decision: "cleared",
        endsAt: "2027-03-01",
        startsAt: "2026-12-01",
        studentName: "Nina Vidal",
      })
    ).toBe(
      "Clear Nina Vidal to start OJT at Northwind Systems Inc. from Dec 1, 2026 to Mar 1, 2027. The adviser writes one clearance decision. The student can start OJT."
    );
  });

  it("names the student and the next actor before a return", () => {
    expect(
      clearanceDecisionEffect({
        companyName: "Northwind Systems Inc.",
        decision: "returned",
        endsAt: "",
        startsAt: "",
        studentName: "Nina Vidal",
      })
    ).toBe(
      "Return the folder to Nina Vidal. The student reads the reason beside the checklist. The student sends the full corrected set. OJT cannot start before clearance."
    );
  });

  it("states the receipt rule in the notice of each decision", () => {
    expect(clearanceDecisionNotice("cleared")).toBe(
      "The student is cleared to start. An accepted offer alone never starts OJT."
    );
    expect(clearanceDecisionNotice("returned")).toBe(
      "The folder is back with the student. OJT cannot start before clearance."
    );
  });
});
