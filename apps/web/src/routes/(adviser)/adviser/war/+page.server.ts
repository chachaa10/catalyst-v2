import { listAdviserWarQueue } from "#lib/server/ojt/gateway.server.js";

import type { PageServerLoad } from "./$types";

/** ADV-WF-001. Assigned students only. No weekly deadline. */
export const load = (async ({ parent, url }) => {
  const { actor } = await parent();
  const search = (url.searchParams.get("search") ?? "").trim();

  return { queue: await listAdviserWarQueue({ actor, search }), search };
}) satisfies PageServerLoad;
