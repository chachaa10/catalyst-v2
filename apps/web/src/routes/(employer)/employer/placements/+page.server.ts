import { readPlacements } from "../employer-reads.server.js";
import { employerScopeOf } from "../employer-scope.js";
import type { PageServerLoad } from "./$types";

/**
 * EMP-WF-004. The students hosted at the own company.
 * The core returns nine narrow fields: no student email, no student ID, no
 * file, and no hours detail.
 */
export const load = (async ({ parent, url }) => {
  const { actor } = await parent();
  const search = (url.searchParams.get("search") ?? "").trim();
  return {
    ...(await readPlacements(actor, search)),
    scope: employerScopeOf(actor),
  };
}) satisfies PageServerLoad;
