import { listSectionCourses } from "@catalyst-v2/core/academics";
import type { Actor } from "@catalyst-v2/core/identity";
import { listStaffAccounts } from "@catalyst-v2/core/identity";
import { listPlacements } from "@catalyst-v2/core/placements";
import { listReviewRequests } from "@catalyst-v2/core/verification";
import { Effect } from "effect";

import type { AdminTermFact } from "#lib/admin/home.js";
import { runServerEffect } from "@/lib/server/effect-result.server.js";

interface BlockedStaffRow {
  courseIds: string[];
  email: string;
  name: string;
  placementIds: string[];
  reviewRequestIds: string[];
  role: "adviser" | "company_manager";
  userId: string;
}

const sum = (values: number[]) =>
  values.reduce((total, value) => total + value, 0);

const readSources = async (actor: Actor) =>
  await runServerEffect(
    Effect.all(
      {
        courses: listSectionCourses({ actor, search: "" }),
        placements: listPlacements({
          actor,
          search: "",
          status: "active",
        }),
        reviews: listReviewRequests({ actor, openOnly: true }),
        staff: listStaffAccounts({ actor }),
      },
      { concurrency: "unbounded" }
    )
  );

type SetupSources = Extract<
  Awaited<ReturnType<typeof readSources>>,
  { ok: true }
>["value"];

type SetupStaffRow = SetupSources["staff"][number];

const idsOf = <T extends { id: string }>(
  rows: readonly T[],
  matches: (row: T) => boolean
) => rows.flatMap((row) => (matches(row) ? [row.id] : []));

const blockedRowOf = (input: {
  courses: SetupSources["courses"];
  placements: SetupSources["placements"];
  reviews: SetupSources["reviews"];
  row: SetupStaffRow;
}) => {
  const { courses, placements, reviews, row } = input;
  const role = row.role === "company_manager" ? "company_manager" : "adviser";

  if (row.role !== "adviser" && row.role !== "company_manager") {
    return null;
  }

  if (row.state !== "deactivated") {
    return null;
  }

  const courseIds =
    role === "adviser"
      ? idsOf(courses, (course) => course.adviserId === row.id)
      : [];

  const placementIds =
    role === "adviser"
      ? idsOf(placements, (placement) => placement.adviserId === row.id)
      : [];

  const reviewRequestIds =
    role === "company_manager"
      ? idsOf(reviews, (review) => review.company_managerId === row.id)
      : [];

  if (courseIds.length + placementIds.length + reviewRequestIds.length === 0) {
    return null;
  }

  return {
    courseIds,
    email: row.email,
    name: row.name,
    placementIds,
    reviewRequestIds,
    role,
    userId: row.id,
  } satisfies BlockedStaffRow;
};

const blockedRowsOf = (sources: SetupSources) =>
  sources.staff.flatMap((row) => {
    const blocked = blockedRowOf({ ...sources, row });

    return blocked === null ? [] : [blocked];
  });

export const readAdminSetup = async (input: {
  actor: Actor;
  term: AdminTermFact | null;
}) => {
  const result = await readSources(input.actor);

  if (!result.ok) {
    return { ok: false };
  }

  const termCode = input.term?.code ?? null;

  const liveCourses = result.value.courses.filter(
    (course) => course.archivedAt === null
  );

  const termCourses =
    termCode !== null && termCode.length > 0
      ? liveCourses.filter((course) => course.termCode === termCode)
      : [];

  const openReviews = result.value.reviews.filter(
    (review) => review.closedAt === null
  );

  const blocked = blockedRowsOf({
    ...result.value,
    courses: liveCourses,
    reviews: openReviews,
  });

  return {
    ok: true,
    value: {
      blocked,
      facts: {
        blockedCompanyManagers: blocked.filter(
          (row) => row.role === "company_manager"
        ).length,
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
