/**
 * The Admin Home next action, for ticket #41.
 *
 * The model reads the term and the setup facts and returns one action.
 * The order is hard. A failed setup read wins over every step, because the
 * screen must not name a setup step while a read may hold rows. A staff member
 * who cannot sign in wins over the setup steps, because live work waits on that
 * person. The remaining steps follow the term setup order of ADM-WF-001:
 * section course, roster, then the active term.
 */
import type { StatusTone } from "#lib/components/app/types.js";

/** One read from the server. `ok: false` means the read did not answer. */
export type ReadResult<T> = { ok: false } | { ok: true; value: T };

export interface AdminTermFact {
  code: string;
  endsAt: string;
  id: string;
  name: string;
  startsAt: string;
  state: string;
}

/** The facts that the Admin setup reads. The counts come from live records. */
export interface AdminSetupFacts {
  /** Auditors who cannot sign in and still own a review request. */
  blockedAuditors: number;
  /** Section courses that name a blocked adviser. */
  blockedCourses: number;
  /** Live placements that name a blocked adviser. */
  blockedPlacements: number;
  /** Review requests that name a blocked auditor and stay open. */
  blockedReviews: number;
  /** Every staff account that cannot sign in and still names live work. */
  blockedStaff: number;
  /** Students enrolled in the section courses of the term. */
  rosterCount: number;
  /** Section courses that belong to the term. */
  sectionCourses: number;
}

export interface AdminSetupInput {
  facts: ReadResult<AdminSetupFacts>;
  term: AdminTermFact | null;
}

export type AdminActionState =
  | "access"
  | "courses"
  | "ready"
  | "roster"
  | "term_absent"
  | "term_planned"
  | "unavailable";

export interface AdminNextAction {
  /** The one main control. `null` means no safe action is known. */
  action: { href: string; label: string } | null;
  description: string;
  /** The state word the Admin reads first. */
  label: string;
  /** The read failed, so the screen offers a retry. */
  retry: boolean;
  state: AdminActionState;
  title: string;
  tone: StatusTone;
}

export type AdminCheckState = "blocked" | "done" | "open";

/** One setup check that the Home shows beside the next action. */
export interface AdminSetupCheck {
  href: string;
  label: string;
  state: AdminCheckState;
  value: string;
}

const STAFF_HREF = "/admin/staff#access-exceptions";
const ROSTER_HREF = "/admin/students/import";
const COURSE_HREF = "/admin/section-courses/new";

const countLabel = (count: number, one: string, many: string): string =>
  `${count} ${count === 1 ? one : many}`;

const unavailableAction = (): AdminNextAction => ({
  action: null,
  description:
    "The setup status did not load, so this screen cannot name the next step. Retry the read. Do not start a new setup step.",
  label: "Status not loaded",
  retry: true,
  state: "unavailable",
  title: "The setup status did not load",
  tone: "warning",
});

/** The work that a blocked staff account still names, as one phrase. */
const heldWork = (facts: AdminSetupFacts): string => {
  const parts = [
    facts.blockedCourses > 0
      ? countLabel(facts.blockedCourses, "section course", "section courses")
      : null,
    facts.blockedPlacements > 0
      ? countLabel(facts.blockedPlacements, "live placement", "live placements")
      : null,
    facts.blockedReviews > 0
      ? countLabel(facts.blockedReviews, "review request", "review requests")
      : null,
  ].filter((part): part is string => part !== null);

  if (parts.length === 0) {
    return "no live record";
  }
  if (parts.length === 1) {
    return parts[0] ?? "no live record";
  }
  return `${parts.slice(0, -1).join(", ")}, and ${parts.at(-1)}`;
};

const accessAction = (facts: AdminSetupFacts): AdminNextAction => ({
  action: { href: STAFF_HREF, label: "Recover the staff access" },
  description: `${countLabel(facts.blockedStaff, "staff account", "staff accounts")} cannot sign in and still holds ${heldWork(facts)}. Restore the access or move the work. The new owner makes the decision.`,
  label: "Access exception",
  retry: false,
  state: "access",
  title: "Recover the staff access",
  tone: "danger",
});

/**
 * The next action for Admin Home.
 * The state order is: read, term, staff access, section course, roster, and
 * active term. Each state names one control and the record that it changes.
 */
export const nextAdminAction = (input: AdminSetupInput): AdminNextAction => {
  const { facts: factsRead, term } = input;
  if (!factsRead.ok) {
    return unavailableAction();
  }

  if (term === null) {
    return {
      action: { href: "/admin/terms/new", label: "Create the term" },
      description:
        "No term is open. Create the planned term, then add a section course, the roster, and the staff accounts.",
      label: "No term",
      retry: false,
      state: "term_absent",
      title: "Create the term",
      tone: "attention",
    };
  }

  const facts = factsRead.value;
  if (facts.blockedStaff > 0) {
    return accessAction(facts);
  }

  if (facts.sectionCourses === 0) {
    return {
      action: { href: COURSE_HREF, label: "Create a section course" },
      description: `${term.name} holds no section course. Add one and assign its adviser before the roster.`,
      label: "Setup",
      retry: false,
      state: "courses",
      title: "Create a section course",
      tone: "attention",
    };
  }

  if (facts.rosterCount === 0) {
    return {
      action: { href: ROSTER_HREF, label: "Import the roster" },
      description:
        "The term holds no student. Preview the roster file first. The import writes the student and the enrollment, and no account.",
      label: "Setup",
      retry: false,
      state: "roster",
      title: "Import the roster",
      tone: "attention",
    };
  }

  if (term.state !== "active") {
    return {
      action: { href: `/admin/terms/${term.id}`, label: "Activate the term" },
      description: `The roster holds ${countLabel(facts.rosterCount, "student", "students")}. Activate ${term.name} to accept new postings and placements. One term is active at a time.`,
      label: "Planned",
      retry: false,
      state: "term_planned",
      title: "Activate the term",
      tone: "attention",
    };
  }

  return {
    action: { href: `/admin/terms/${term.id}`, label: "Open the term" },
    description: `${term.name} is active and the setup checks pass. The queues on this screen hold the work that waits.`,
    label: "Ready",
    retry: false,
    state: "ready",
    title: "The term is ready",
    tone: "success",
  };
};

/**
 * The setup checks that the Home lists beside the next action.
 * A failed read names no check, so the screen never reports a false pass.
 */
export const adminSetupChecks = (input: AdminSetupInput): AdminSetupCheck[] => {
  const { facts: factsRead, term } = input;
  if (!factsRead.ok) {
    return [];
  }
  const facts = factsRead.value;
  const termDone = term !== null && term.state === "active";
  const termState: AdminCheckState = termDone ? "done" : "open";
  return [
    {
      href: term ? `/admin/terms/${term.id}` : "/admin/terms/new",
      label: "Term",
      state: term === null ? "open" : termState,
      value: term === null ? "No term is open" : `The term is ${term.state}`,
    },
    {
      href: STAFF_HREF,
      label: "Staff access",
      state: facts.blockedStaff > 0 ? "blocked" : "done",
      value:
        facts.blockedStaff > 0
          ? `${countLabel(facts.blockedStaff, "staff account", "staff accounts")} cannot sign in`
          : "All staff can sign in",
    },
    {
      href: "/admin/section-courses",
      label: "Section courses",
      state: facts.sectionCourses > 0 ? "done" : "open",
      value: countLabel(
        facts.sectionCourses,
        "section course",
        "section courses"
      ),
    },
    {
      href: ROSTER_HREF,
      label: "Roster",
      state: facts.rosterCount > 0 ? "done" : "open",
      value: countLabel(facts.rosterCount, "student", "students"),
    },
  ];
};
