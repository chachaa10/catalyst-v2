import { describe, expect, it } from "vite-plus/test";

import { adminSetupChecks, nextAdminAction } from "@/lib/features/admin/home";
import type {
  AdminSetupFacts,
  AdminSetupInput,
  AdminTermFact,
} from "@/lib/features/admin/home";

const termOf: (state: string) => AdminTermFact = (state) => ({
  code: "2026-2027-1",
  endsAt: "2026-12-20T00:00:00.000Z",
  id: "term-1",
  name: "AY 2026-2027 First Semester",
  startsAt: "2026-08-01T00:00:00.000Z",
  state,
});

const factsOf: (overrides?: Partial<AdminSetupFacts>) => AdminSetupFacts = (
  overrides = {}
) => ({
  blockedAuditors: 0,
  blockedCompanyManagers: 0,
  blockedCourses: 0,
  blockedPlacements: 0,
  blockedReviews: 0,
  blockedStaff: 0,
  rosterCount: 12,
  sectionCourses: 2,
  ...overrides,
});

const inputOf: (overrides?: Partial<AdminSetupInput>) => AdminSetupInput = (
  overrides = {}
) => ({
  facts: { ok: true, value: factsOf() },
  term: termOf("active"),
  ...overrides,
});

describe("the Admin next action", () => {
  it("asks for a retry and holds no action when the setup read fails", () => {
    const action = nextAdminAction(inputOf({ facts: { ok: false } }));

    expect(action.state).toBe("unavailable");
    expect(action.retry).toBeTruthy();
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
    expect(action.action).toStrictEqual({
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

    expect({
      action: action.action,
      description: {
        course: action.description.includes("1 section course"),
        review: action.description.includes("1 review request"),
        staff: action.description.includes("1 staff account"),
      },
      state: action.state,
      tone: action.tone,
    }).toStrictEqual({
      action: {
        href: "/admin/staff#access-exceptions",
        label: "Recover the staff access",
      },
      description: { course: true, review: true, staff: true },
      state: "access",
      tone: "danger",
    });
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
    expect(action.action).toStrictEqual({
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
    expect(action.action).toStrictEqual({
      href: "/admin/students/import",
      label: "Import the roster",
    });
  });

  it("asks to activate a planned term that holds its roster", () => {
    const action = nextAdminAction(inputOf({ term: termOf("planned") }));

    expect(action.state).toBe("term_planned");
    expect(action.action).toStrictEqual({
      href: "/admin/terms/term-1",
      label: "Activate the term",
    });
  });

  it("states that the term is ready when no exception waits", () => {
    const action = nextAdminAction(inputOf());

    expect(action.state).toBe("ready");
    expect(action.retry).toBeFalsy();
    expect(action.tone).toBe("success");
    expect(action.action).toStrictEqual({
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

    expect(checks.map((check) => check.label)).toStrictEqual([
      "Term",
      "Staff access",
      "Section courses",
      "Roster",
    ]);
    expect(checks.map((check) => check.state)).toStrictEqual([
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

    expect(checks.map((check) => check.state)).toStrictEqual([
      "done",
      "done",
      "done",
      "done",
    ]);
  });

  it("names no check when a read did not answer", () => {
    expect(adminSetupChecks(inputOf({ facts: { ok: false } }))).toStrictEqual(
      []
    );
  });
});
