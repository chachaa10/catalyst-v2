import { loadStudentSchedule } from "#lib/server/student/schedule/load.server.ts";

import type { PageServerLoad } from "./$types";

export const load = (async ({ parent }) => {
  const { actor } = await parent();

  const resolveDeferred = async () => ({
    schedule: await loadStudentSchedule(actor),
  });

  const deferred = resolveDeferred();

  return { deferred };
}) satisfies PageServerLoad;
