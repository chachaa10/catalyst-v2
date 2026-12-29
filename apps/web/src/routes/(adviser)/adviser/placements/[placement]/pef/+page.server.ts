import { loadRoleHome } from "#lib/features/role-home/role-home.server.ts";
import { pageOf } from "#lib/server/admin-load.server.ts";
import { changePef, loadPefPage } from "#lib/server/ojt/pef.server.ts";

import type { Actions, PageServerLoad } from "./$types";

export const load = (async ({ locals, params, url }) => {
  const { actor } = await loadRoleHome(locals.session, "adviser");

  return await loadPefPage(
    actor,
    params.placement,
    pageOf(url.searchParams.get("history"))
  );
}) satisfies PageServerLoad;

export const actions = {
  record: async ({ locals, params, request }) => {
    const { actor } = await loadRoleHome(locals.session, "adviser");

    return await changePef(actor, params.placement, request);
  },
} satisfies Actions;
