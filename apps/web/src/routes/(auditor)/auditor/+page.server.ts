import { listAuditorQueue } from "#lib/server/ojt/gateway.server.js";

import type { PageServerLoad } from "./$types";

export const load = (async ({ parent }) => {
  const { actor } = await parent();

  return { queue: await listAuditorQueue({ actor, search: "" }) };
}) satisfies PageServerLoad;
