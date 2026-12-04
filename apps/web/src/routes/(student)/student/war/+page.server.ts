import {
  getOwnHours,
  listOwnWarWeeks,
} from "#lib/server/ojt/gateway.server.js";

import type { PageServerLoad } from "./$types";

export const load = (async ({ parent }) => {
  const { actor } = await parent();

  const [hours, weeks] = await Promise.all([
    getOwnHours({ actor }),
    listOwnWarWeeks({ actor }),
  ]);

  return {
    hours,
    scope: {
      assignmentId: actor.assignmentId,
      role: actor.role,
      userId: actor.userId,
    },
    weeks,
  };
}) satisfies PageServerLoad;
