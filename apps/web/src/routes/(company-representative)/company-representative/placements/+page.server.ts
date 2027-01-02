import { loadRoleHome } from "#lib/features/role-home/role-home.server.ts";
import { loadRepresentativePlacements } from "#lib/server/representative/placements.server.ts";

import type { PageServerLoad } from "./$types";

export const load = (async ({ locals, url }) => {
  const { account, actor } = await loadRoleHome(
    locals.session,
    "company_representative"
  );

  const deferred = (async () =>
    await loadRepresentativePlacements(actor, url))();

  return {
    account,
    deferred,
  };
}) satisfies PageServerLoad;
