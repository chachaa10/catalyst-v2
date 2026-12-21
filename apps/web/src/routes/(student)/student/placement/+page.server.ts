import { loadStudentPlacement } from "#lib/server/student/placement/load.server.ts";

import type { PageServerLoad } from "./$types";

export const load = (async ({ parent }) => {
  const { actor } = await parent();
  const placement = await loadStudentPlacement(actor);

  return { placement };
}) satisfies PageServerLoad;
