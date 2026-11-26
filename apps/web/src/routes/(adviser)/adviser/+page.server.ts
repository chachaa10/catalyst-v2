import { fail } from "@sveltejs/kit";

import { actorForRequest } from "#lib/server/ojt/actor.server.js";
import { readAdviserDashboard } from "#lib/server/ojt/gateway.server.js";
import {
  listOwnNoticesFor,
  markOwnNoticesRead,
  readOwnNoticeCounts,
} from "#lib/server/ojt/notices.server.js";
import { ojtFailureStatus } from "#lib/server/ojt/result.server.js";

import type { Actions, PageServerLoad } from "./$types";

export const load = (async ({ parent }) => {
  const { actor } = await parent();

  const [dashboard, notices, counts] = await Promise.all([
    readAdviserDashboard({ actor }),
    listOwnNoticesFor({ actor, limit: 5 }),
    readOwnNoticeCounts({ actor }),
  ]);

  return {
    counts: counts.ok ? counts.value : { failed: 0, unread: 0 },
    dashboard,
    notices,
  };
}) satisfies PageServerLoad;

export const actions = {
  markRead: async ({ locals }) => {
    const actor = await actorForRequest(locals.session, "adviser");
    const result = await markOwnNoticesRead({ actor });

    if (!result.ok) {
      return fail(ojtFailureStatus(result.failure), {
        message: result.failure.message,
      });
    }

    return { notice: "The notices are marked as read." };
  },
} satisfies Actions;
