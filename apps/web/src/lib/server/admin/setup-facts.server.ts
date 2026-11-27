/**
 * The setup facts for Admin Home and the staff screen, for ticket #41.
 *
 * One read serves both screens, so the count on the Home matches the row that
 * the Admin can act on. A failed read returns `ok: false`. The screen then names
 * no setup step, because a read that did not answer may hold rows.
 */
import { listSectionCourses } from "@catalyst-v2/core/academics";
import type { Actor } from "@catalyst-v2/core/identity";
import { listStaffAccounts } from "@catalyst-v2/core/identity";
import { listPlacements } from "@catalyst-v2/core/placements";
import { listReviewRequests } from "@catalyst-v2/core/verification";
import { Effect } from "effect";

import type {
  AdminSetupFacts,
  AdminTermFact,
  ReadResult,
} from "#lib/admin/home.js";

import { runServerEffect } from "../effect-result.server.js";

/** One staff account that cannot sign in and still names live work. */
export interface BlockedStaffRow {
  courseIds: string[];
  email: string;
  name: string;
  placementIds: string[];
  reviewRequestIds: string[];
  role: "adviser" | "auditor";
  userId: string;
}

export interface AdminSetupRead {
  blocked: BlockedStaffRow[];
  facts: AdminSetupFacts;
}

const sum = (values: number[]): number =>
  values.reduce((total, value) => total + value, 0);

export const emptySetupFacts = (): AdminSetupFacts => ({
  blockedAuditors: 0,
  blockedCourses: 0,
  blockedPlacements: 0,
  blockedReviews: 0,
  blockedStaff: 0,
  rosterCount: 0,
  sectionCourses: 0,
});

/**
 * Read the term setup facts and the staff access exceptions.
 * The Admin role reads the staff, the section courses, the live placements, and
 * the open review requests. No file and no private note leaves this read.
 */
export const readAdminSetup = async (input: {
  actor: Actor;
  term: AdminTermFact | null;
}): Promise<ReadResult<AdminSetupRead>> => {
  const result = await runServerEffect(
    Effect.all(
      {
        courses: listSectionCourses({ actor: input.actor, search: "" }),
        placements: listPlacements({
          actor: input.actor,
          search: "",
          status: "active",
        }),
        reviews: listReviewRequests({ actor: input.actor, openOnly: true }),
        staff: listStaffAccounts({ actor: input.actor }),
      },
      { concurrency: "unbounded" }
    )
  );

  if (!result.ok) {
    return { ok: false };
  }

  const { courses, placements, reviews, staff } = result.value;
  const termCode = input.term?.code ?? null;
  const liveCourses = courses.filter((course) => course.archivedAt === null);
  const termCourses = termCode
    ? liveCourses.filter((course) => course.termCode === termCode)
    : [];
  const openReviews = reviews.filter((review) => review.closedAt === null);

  const blocked: BlockedStaffRow[] = [];
  for (const row of staff) {
    const role = row.role === "auditor" ? "auditor" : "adviser";
    if (row.role !== "adviser" && row.role !== "auditor") {
      continue;
    }
    if (row.state !== "deactivated") {
      continue;
    }
    const courseIds =
      role === "adviser"
        ? liveCourses
            .filter((course) => course.adviserId === row.id)
            .map((course) => course.id)
        : [];
    const placementIds =
      role === "adviser"
        ? placements
            .filter((placement) => placement.adviserId === row.id)
            .map((placement) => placement.id)
        : [];
    const reviewRequestIds =
      role === "auditor"
        ? openReviews
            .filter((review) => review.auditorId === row.id)
            .map((review) => review.id)
        : [];
    if (
      courseIds.length + placementIds.length + reviewRequestIds.length ===
      0
    ) {
      continue;
    }
    blocked.push({
      courseIds,
      email: row.email,
      name: row.name,
      placementIds,
      reviewRequestIds,
      role,
      userId: row.id,
    });
  }

  return {
    ok: true,
    value: {
      blocked,
      facts: {
        blockedAuditors: blocked.filter((row) => row.role === "auditor").length,
        blockedCourses: sum(blocked.map((row) => row.courseIds.length)),
        blockedPlacements: sum(blocked.map((row) => row.placementIds.length)),
        blockedReviews: sum(blocked.map((row) => row.reviewRequestIds.length)),
        blockedStaff: blocked.length,
        rosterCount: sum(termCourses.map((course) => course.studentCount)),
        sectionCourses: termCourses.length,
      },
    },
  };
};
