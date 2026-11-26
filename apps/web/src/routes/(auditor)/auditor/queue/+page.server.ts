import { listAuditorQueue } from "#lib/server/ojt/gateway.server.js";

import type { PageServerLoad } from "./$types";

/** AUD-WF-003. An auditor claims one request. The first claim wins. */
export const load = (async ({ parent, url }) => {
  const { actor } = await parent();
  const search = (url.searchParams.get("search") ?? "").trim();

  return {
    conflictDeclared: url.searchParams.get("conflict") === "1",
    queue: await listAuditorQueue({ actor, search }),
    search,
  };
}) satisfies PageServerLoad;
