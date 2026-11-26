import { listCompanyPlacements } from "#lib/server/ojt/employer.server.js";

import type { PageServerLoad } from "./$types";

/**
 * EMP-WF-004. The company names the supervisor who signs the printed weekly
 * reports. That person needs no Catalyst account, and Catalyst records no
 * evaluation of its own.
 *
 * The company placement list is not in the core facade yet, so the screen
 * states that plainly and holds no write.
 */
export const load = (async ({ parent }) => {
  const { actor } = await parent();

  return { placements: await listCompanyPlacements({ actor }) };
}) satisfies PageServerLoad;
