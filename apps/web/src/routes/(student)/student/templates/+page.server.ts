import { loadTemplatesList } from "#lib/server/student/templates/list.server.ts";

import type { PageServerLoad } from "./$types";

export const load = (async ({ parent }) => {
  const { actor } = await parent();

  const resolveDeferred = async () => ({
    result: await loadTemplatesList(actor),
    retryHref: "/student/templates",
  });

  const deferred = resolveDeferred();

  return { deferred };
}) satisfies PageServerLoad;
