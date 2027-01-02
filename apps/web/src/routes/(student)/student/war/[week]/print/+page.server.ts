import { readWarDetail } from "#lib/server/student/work/war.server.ts";

import type { PageServerLoad } from "./$types";

export const load = (async ({ parent, params }) => {
  const { actor } = await parent();
  const { week } = params;

  const resolveDeferred = async () => ({
    war: await readWarDetail({ actor, copyJournal: null, week }),
    week,
  });

  const deferred = resolveDeferred();

  return { deferred };
}) satisfies PageServerLoad;
