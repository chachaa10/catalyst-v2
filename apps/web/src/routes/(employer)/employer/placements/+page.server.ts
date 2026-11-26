import { listCompanyPlacements } from "#lib/server/ojt/employer.server.js";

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
    placements: await listCompanyPlacements({ actor, search }),
    search,
  };
}) satisfies PageServerLoad;
