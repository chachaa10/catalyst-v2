import { readRequestsListPage } from "#lib/server/student/account/requests.server.ts";

import type { PageServerLoad } from "./$types";

export const load = (async ({ parent, url }) => {
  const { actor } = await parent();

  const page = await readRequestsListPage({
    actor,
    kind: url.searchParams.get("type"),
    status: url.searchParams.get("status"),
  });

  return { page };
}) satisfies PageServerLoad;
