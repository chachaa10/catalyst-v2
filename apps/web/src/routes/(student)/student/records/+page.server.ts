import { loadOjtRecordsList } from "#lib/server/student/records/load.server.ts";

import type { PageServerLoad } from "./$types";

export const load = (async ({ parent }) => {
  const { actor } = await parent();

  return {
    result: await loadOjtRecordsList(actor),
    retryHref: "/student/records",
  };
}) satisfies PageServerLoad;
