import { loadRoleHome } from "#lib/features/role-home/role-home.server.ts";
import { loadAdviserPlacements } from "#lib/server/adviser/work-records.server.ts";

import type { PageServerLoad } from "./$types";

export const load = (async ({ locals, url }) => {
  const { account, actor } = await loadRoleHome(locals.session, "adviser");

  const deferred = (async () => await loadAdviserPlacements(actor, url))();

  return {
    account,
    deferred,
  };
}) satisfies PageServerLoad;
