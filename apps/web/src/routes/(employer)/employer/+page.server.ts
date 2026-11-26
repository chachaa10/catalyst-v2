import {
  getOwnCompany,
  listCompanyApplications,
  listCompanyPlacements,
  listOwnPostings,
} from "#lib/server/ojt/gateway.server.js";

import type { PageServerLoad } from "./$types";

export const load = (async ({ parent }) => {
  const { actor } = await parent();

  const [company, postings, applications, placements] = await Promise.all([
    getOwnCompany({ actor }),
    listOwnPostings({ actor }),
    listCompanyApplications({ actor }),
    listCompanyPlacements({ actor }),
  ]);

  return { applications, company, placements, postings };
}) satisfies PageServerLoad;
