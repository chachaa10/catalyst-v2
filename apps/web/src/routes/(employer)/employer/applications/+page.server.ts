import { listCompanyApplications } from "#lib/server/ojt/gateway.server.js";

import type { PageServerLoad } from "./$types";

/** EMP-WF-003. The company queue shows narrow student fields only. */
export const load = (async ({ parent }) => {
  const { actor } = await parent();

  return { applications: await listCompanyApplications({ actor }) };
}) satisfies PageServerLoad;
