import { getOwnWarWeek, requireOjt } from "#lib/server/ojt/gateway.server.js";

import type { PageServerLoad } from "./$types";

/** The print review. It shows the layout that the supervisor will sign. */
export const load = (async ({ parent, params }) => {
  const { actor } = await parent();

  return {
    detail: requireOjt(await getOwnWarWeek({ actor, reportId: params.id })),
  };
}) satisfies PageServerLoad;
