import { listAdviserWarQueue } from "#lib/server/ojt/gateway.server.js";

import type { PageServerLoad } from "./$types";

export const load = (async ({ depends, parent, url }) => {
  depends("app:adviser");
  const { actor } = await parent();
  const search = (url.searchParams.get("search") ?? "").trim();

  return { queue: await listAdviserWarQueue({ actor, search }), search };
}) satisfies PageServerLoad;
