import { loadTemplatesList } from "#lib/server/student/templates/list.server.ts";

import type { PageServerLoad } from "./$types";

export const load = (async ({ parent }) => {
  const { actor } = await parent();

  return {
    result: await loadTemplatesList(actor),
    retryHref: "/student/templates",
  };
}) satisfies PageServerLoad;
