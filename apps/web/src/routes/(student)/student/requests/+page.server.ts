import { readRequestsListPage } from "#lib/server/student/account/requests.server.ts";

import type { PageServerLoad } from "./$types";

export const load = (async ({ parent, url }) => {
  const { actor } = await parent();

  const kind = url.searchParams.get("type");
  const status = url.searchParams.get("status");

  const resolveDeferred = async () => ({
    page: await readRequestsListPage({ actor, kind, status }),
  });

  const deferred = resolveDeferred();

  return { deferred };
}) satisfies PageServerLoad;
