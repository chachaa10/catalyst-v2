import { loadExternalList } from "#lib/server/student/recruitment/external/load.server.ts";

import type { PageServerLoad } from "./$types";

export const load = (async ({ locals }) =>
  await loadExternalList(locals)) satisfies PageServerLoad;
