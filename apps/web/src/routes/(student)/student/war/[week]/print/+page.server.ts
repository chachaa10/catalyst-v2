import { readWarDetail } from "#lib/server/student/work/war.server.ts";

import type { PageServerLoad } from "./$types";

export const load = (async ({ parent, params }) => {
  const { actor } = await parent();

  const war = await readWarDetail({
    actor,
    copyJournal: null,
    week: params.week,
  });

  return { war, week: params.week };
}) satisfies PageServerLoad;
