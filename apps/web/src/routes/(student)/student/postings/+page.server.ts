import {
  listOwnApplications,
  listOpenPostings,
} from "#lib/server/ojt/marketplace.server.js";
import { getOwnStudentFacts } from "#lib/server/ojt/student-facts.server.js";

import type { PageServerLoad } from "./$types";

export const load = (async ({ parent, url }) => {
  const { actor } = await parent();
  const search = (url.searchParams.get("search") ?? "").trim();

  const [postings, applications, student] = await Promise.all([
    listOpenPostings({ actor, search }),
    listOwnApplications({ actor, search: "" }),
    getOwnStudentFacts({ actor }),
  ]);

  return {
    appliedPostingIds: applications.ok
      ? applications.value.map((row) => row.postingId)
      : [],
    applicationsOk: applications.ok,
    postings,
    search,
    student,
    studentOk: student.ok && student.value !== null,
  };
}) satisfies PageServerLoad;
