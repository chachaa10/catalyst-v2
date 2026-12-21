import { loadStudentSchedule } from "#lib/server/student/schedule/load.server.ts";

import type { PageServerLoad } from "./$types";

export const load = (async ({ parent }) => {
  const { actor } = await parent();
  const schedule = await loadStudentSchedule(actor);

  return { schedule };
}) satisfies PageServerLoad;
