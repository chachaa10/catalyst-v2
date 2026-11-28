/**
 * The Admin Home next action. The ticket is #41.
 * The model reads the term and the setup exceptions and returns one action.
 * A failed read must ask for a retry and must never name a setup step.
 */
import { describe, expect, it } from "vitest";

import { adminSetupChecks, nextAdminAction } from "../src/lib/admin/home";
import type {
  AdminSetupFacts,
  AdminSetupInput,
  AdminTermFact,
} from "../src/lib/admin/home";

/** Synthetic rows. They name no real school record. */
const termOf = (state: string): AdminTermFact => ({
  code: "2026-2027-1",
  endsAt: "2026-12-20T00:00:00.000Z",
  id: "term-1",
  name: "AY 2026-2027 First Semester",
  startsAt: "2026-08-01T00:00:00.000Z",
  state,
});

const factsOf = (
  overrides: Partial<AdminSetupFacts> = {}
): AdminSetupFacts => ({
  blockedAuditors: 0,
  blockedCourses: 0,
  blockedPlacements: 0,
  blockedReviews: 0,
  blockedStaff: 0,
  rosterCount: 12,
  sectionCourses: 2,
  ...overrides,
});

const inputOf = (
  overrides: Partial<AdminSetupInput> = {}
): AdminSetupInput => ({
  facts: { ok: true, value: factsOf() },
  term: termOf("active"),
  ...overrides,
});

describe("the Admin next action", () => {
  it("asks for a retry and holds no action when the setup read fails", () => {
    const action = nextAdminAction(inputOf({ facts: { ok: false } }));

    expect(action.state).toBe("unavailable");
    expect(action.retry).toBe(true);
    expect(action.action).toBeNull();
    expect(action.tone).toBe("warning");
    expect(action.description).toContain("Retry");
  });

  it("asks for the term first when the school holds no term", () => {
    const action = nextAdminAction(
      inputOf({
        facts: {
          ok: true,
          value: factsOf({ rosterCount: 0, sectionCourses: 0 }),
        },
        term: null,
      })
    );

    expect(action.state).toBe("term_absent");
    expect(action.action).toEqual({
      href: "/admin/terms/new",
      label: "Create the term",
    });
    expect(action.tone).toBe("attention");
  });

  it("recovers the staff access before the remaining setup steps", () => {
    const action = nextAdminAction(
      inputOf({
        facts: {
          ok: true,
          value: factsOf({
            blockedCourses: 1,
            blockedPlacements: 1,
            blockedReviews: 1,
            blockedStaff: 1,
            rosterCount: 0,
            sectionCourses: 0,
          }),
        },
        term: termOf("planned"),
      })
    );

    expect(action.state).toBe("access");
    expect(action.action).toEqual({
      href: "/admin/staff#access-exceptions",
      label: "Recover the staff access",
    });
    expect(action.description).toContain("1 staff account");
    expect(action.description).toContain("1 section course");
    expect(action.description).toContain("1 review request");
    expect(action.tone).toBe("danger");
  });

  it("asks for a section course when the term holds none", () => {
    const action = nextAdminAction(
      inputOf({
        facts: {
          ok: true,
          value: factsOf({ rosterCount: 0, sectionCourses: 0 }),
        },
        term: termOf("planned"),
      })
    );

    expect(action.state).toBe("courses");
    expect(action.action).toEqual({
      href: "/admin/section-courses/new",
      label: "Create a section course",
    });
  });

  it("asks for the roster import when the term holds no student", () => {
    const action = nextAdminAction(
      inputOf({
        facts: { ok: true, value: factsOf({ rosterCount: 0 }) },
        term: termOf("planned"),
      })
    );

    expect(action.state).toBe("roster");
    expect(action.action).toEqual({
      href: "/admin/students/import",
      label: "Import the roster",
    });
  });

  it("asks to activate a planned term that holds its roster", () => {
    const action = nextAdminAction(inputOf({ term: termOf("planned") }));

    expect(action.state).toBe("term_planned");
    expect(action.action).toEqual({
      href: "/admin/terms/term-1",
      label: "Activate the term",
    });
  });

  it("states that the term is ready when no exception waits", () => {
    const action = nextAdminAction(inputOf());

    expect(action.state).toBe("ready");
    expect(action.retry).toBe(false);
    expect(action.tone).toBe("success");
    expect(action.action).toEqual({
      href: "/admin/terms/term-1",
      label: "Open the term",
    });
  });
});

describe("the Admin setup checks", () => {
  it("names the term, the access exception, the courses, and the roster", () => {
    const checks = adminSetupChecks(
      inputOf({
        facts: {
          ok: true,
          value: factsOf({ blockedStaff: 1, rosterCount: 0 }),
        },
        term: termOf("planned"),
      })
    );

    expect(checks.map((check) => check.label)).toEqual([
      "Term",
      "Staff access",
      "Section courses",
      "Roster",
    ]);
    expect(checks.map((check) => check.state)).toEqual([
      "open",
      "blocked",
      "done",
      "open",
    ]);
    expect(checks[1]?.value).toContain("1 staff account");
    expect(checks[3]?.value).toContain("0 students");
  });

  it("marks every check done when no exception waits", () => {
    const checks = adminSetupChecks(inputOf());

    expect(checks.map((check) => check.state)).toEqual([
      "done",
      "done",
      "done",
      "done",
    ]);
  });

  it("names no check when a read did not answer", () => {
    expect(adminSetupChecks(inputOf({ facts: { ok: false } }))).toEqual([]);
  });
});
