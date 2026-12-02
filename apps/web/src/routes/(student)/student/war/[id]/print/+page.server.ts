import { getOwnWarWeek, requireOjt } from "#lib/server/ojt/gateway.server.js";

import type { PageServerLoad } from "./$types";

/**
 * The print review. It shows the layout that the supervisor will sign.
 *
 * Cache policy: this read belongs to SvelteKit load only. A print view has no
 * interactive fetch, so it reads fresh data on every navigation.
 */
export const load = (async ({ parent, params }) => {
  const { actor } = await parent();

  return {
    detail: requireOjt(await getOwnWarWeek({ actor, reportId: params.id })),
  };
}) satisfies PageServerLoad;
