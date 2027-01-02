import { loadExternalList } from "#lib/server/student/recruitment/external/load.server.ts";
import { requireStudent } from "#lib/server/student/session.server.ts";

import type { PageServerLoad } from "./$types";

export const load = (async ({ locals }) => {
  await requireStudent(locals);
  const deferred = (async () => await loadExternalList(locals))();

  return { deferred };
}) satisfies PageServerLoad;
