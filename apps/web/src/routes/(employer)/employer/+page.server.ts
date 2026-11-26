import {
  getOwnCompany,
  listCompanyPlacements,
} from "#lib/server/ojt/gateway.server.js";
import {
  listCompanyApplications,
  listOwnPostings,
} from "#lib/server/ojt/marketplace.server.js";

import type { PageServerLoad } from "./$types";

export const load = (async ({ parent }) => {
  const { actor } = await parent();

  const [company, postings, applications, placements] = await Promise.all([
    getOwnCompany({ actor }),
    listOwnPostings({ actor, search: "" }),
    listCompanyApplications({ actor, search: "" }),
    listCompanyPlacements({ actor, search: "" }),
  ]);

  return { applications, company, placements, postings };
}) satisfies PageServerLoad;
