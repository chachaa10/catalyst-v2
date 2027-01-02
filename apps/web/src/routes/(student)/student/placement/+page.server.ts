import { loadStudentPlacement } from "#lib/server/student/placement/load.server.ts";

import type { PageServerLoad } from "./$types";

export const load = (async ({ parent }) => {
  const { actor } = await parent();

  const resolveDeferred = async () => ({
    placement: await loadStudentPlacement(actor),
  });

  const deferred = resolveDeferred();

  return { deferred };
}) satisfies PageServerLoad;
