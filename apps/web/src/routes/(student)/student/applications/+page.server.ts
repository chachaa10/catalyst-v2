import { listOwnApplications } from "#lib/server/ojt/marketplace.server.js";

import type { PageServerLoad } from "./$types";

export const load = (async ({ parent, url }) => {
  const { actor } = await parent();
  const search = (url.searchParams.get("search") ?? "").trim();

  return { applications: await listOwnApplications({ actor, search }), search };
}) satisfies PageServerLoad;
