import { readAdviserDashboard } from "#lib/server/ojt/gateway.server.js";

import type { PageServerLoad } from "./$types";

export const load = (async ({ parent }) => {
  const { actor } = await parent();

  return { dashboard: await readAdviserDashboard({ actor }) };
}) satisfies PageServerLoad;
