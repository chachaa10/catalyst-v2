import { describe, expect, it } from "vitest";

import { nextStudentAction } from "@/lib/ojt/student-home";
import type { StudentHomeInput } from "@/lib/ojt/student-home";
import type { ClearanceView, WarWeekRow } from "@/lib/ojt/views";

const clearanceOf: (
  state: ClearanceView["state"],
  overrides?: Partial<ClearanceView>
) => ClearanceView = (state, overrides = {}) => ({
  adviserName: "Elena Ramos",
  hostName: "Sample Host Company",
  requiredKinds: [
    "company_acceptance",
    "memorandum_of_agreement",
    "statement_of_co_responsibility",
  ],
  route: "portal",
  state,
  submissions: [],
  ...overrides,
});

const weekOf: (
  status: WarWeekRow["status"],
  weekNumber: number
) => WarWeekRow = (status, weekNumber) => ({
  decidedAt: null,
  id: `week-${weekNumber}`,
  returnReason: status === "returned" ? "The total is wrong." : null,
  revision: 1,
  signedFile: null,
  status,
  studentName: "Sample Student",
  submittedAt: "2026-11-02T00:00:00.000Z",
  totalMinutes: 480,
  weekEnd: "2026-11-08",
  weekNumber,
  weekStart: "2026-11-02",
});

const base: StudentHomeInput = {
  clearance: { ok: true, value: null },
  hasPlacement: false,
  ojtComplete: false,
  targetReached: false,
  weeks: [],
};

const HOME: (overrides?: Partial<StudentHomeInput>) => StudentHomeInput = (
  overrides = {}
) => ({
  ...base,
  ...overrides,
});

describe("the Student Home next action", () => {
  it("asks for the initial folder when the student can act", () => {
    const action = nextStudentAction(
      HOME({ clearance: { ok: true, value: clearanceOf("none") } })
    );

    expect(action.state).toBe("due");
    expect(action.label).toBe("Due");
    expect(action.action).toStrictEqual({
      href: "/student/placement",
      label: "Open the initial folder",
    });
    expect(action.retry).toBeFalsy();
  });

  it("names the adviser while the folder waits for the check", () => {
    const action = nextStudentAction(
      HOME({ clearance: { ok: true, value: clearanceOf("needs_review") } })
    );

    expect(action.state).toBe("with_adviser");
    expect(action.label).toBe("With adviser");
    expect(action.description).toContain("Elena Ramos");

    expect(action.action).toStrictEqual({
      href: "/student/templates",
      label: "Read the school forms",
    });
  });

  it("asks for the corrected set when the adviser returned the folder", () => {
    const action = nextStudentAction(
      HOME({
        clearance: {
          ok: true,
          value: clearanceOf("returned", {
            submissions: [
              {
                decidedAt: null,
                decision: "returned",
                evidence: [],
                id: "clearance-1",
                returnReason: "The MOA carries no attorney seal.",
                revision: 1,
                submittedAt: "2026-11-02T00:00:00.000Z",
              },
            ],
          }),
        },
      })
    );

    expect(action.state).toBe("returned");
    expect(action.label).toBe("Returned");
    expect(action.description).toContain("The MOA carries no attorney seal.");
    expect(action.action?.href).toBe("/student/placement");
  });

  it("asks for the week when the adviser cleared the folder", () => {
    const action = nextStudentAction(
      HOME({
        clearance: { ok: true, value: clearanceOf("cleared") },
        weeks: [weekOf("hours_recorded", 1)],
      })
    );

    expect(action.state).toBe("cleared");
    expect(action.label).toBe("Cleared");
    expect(action.action?.href).toBe("/student/war");
  });

  it("asks for the corrected week before a new draft", () => {
    const action = nextStudentAction(
      HOME({
        clearance: { ok: true, value: clearanceOf("cleared") },
        weeks: [weekOf("returned", 2)],
      })
    );

    expect(action.state).toBe("cleared");
    expect(action.title).toBe("Upload the corrected week");
    expect(action.action?.href).toBe("/student/war");
  });

  it("asks for the finished records when the hours reach the target", () => {
    const action = nextStudentAction(
      HOME({
        clearance: { ok: true, value: clearanceOf("cleared") },
        targetReached: true,
        weeks: [weekOf("hours_recorded", 1)],
      })
    );

    expect(action.state).toBe("cleared");
    expect(action.title).toBe("Finish the OJT records");
    expect(action.action?.href).toBe("/student/records");
  });

  it("states that OJT is complete after the report acceptance", () => {
    const action = nextStudentAction(
      HOME({
        clearance: { ok: true, value: clearanceOf("cleared") },
        ojtComplete: true,
        targetReached: true,
      })
    );

    expect(action.state).toBe("complete");
    expect(action.label).toBe("Complete");
    expect(action.action?.href).toBe("/student/records");
  });

  it("reads a live placement as cleared when the folder row is absent", () => {
    const action = nextStudentAction(HOME({ hasPlacement: true }));

    expect(action.state).toBe("cleared");
    expect(action.label).toBe("Cleared");
    expect(action.action?.href).toBe("/student/war");
  });

  it("offers a retry and no new folder when the status read fails", () => {
    const action = nextStudentAction(HOME({ clearance: { ok: false } }));

    expect(action.state).toBe("unavailable");
    expect(action.retry).toBeTruthy();

    expect(action.action).toBeNull();
    expect(action.description).toMatch(/retry/iu);
  });

  it("keeps the folder status over a later step", () => {
    const action = nextStudentAction(
      HOME({
        clearance: { ok: false },
        ojtComplete: true,
        targetReached: true,
        weeks: [weekOf("returned", 3)],
      })
    );

    expect(action.state).toBe("unavailable");
  });
});
