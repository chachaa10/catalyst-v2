import { getOwnWarWeek, requireOjt } from "#lib/server/ojt/gateway.server.js";

import type { PageServerLoad } from "./$types";

export const load = (async ({ parent, params }) => {
  const { actor } = await parent();

  return {
    detail: requireOjt(await getOwnWarWeek({ actor, reportId: params.id })),
  };
}) satisfies PageServerLoad;
