import { fail } from "@sveltejs/kit";

import { readAdviserDashboard } from "#lib/server/ojt/gateway.server.js";
import {
  listOwnNoticesFor,
  markOwnNoticesRead,
  readOwnNoticeCounts,
} from "#lib/server/ojt/notices.server.js";
import { ojtFailureStatus } from "#lib/server/ojt/result.server.js";

import type { Actions, PageServerLoad } from "./$types";
import { adviserActor } from "./adviser-request.server.js";

export const load = (async ({ depends, parent }) => {
  depends("app:adviser");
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
    scope: {
      assignmentId: actor.assignmentId,
      role: actor.role,
      userId: actor.userId,
    },
  };
}) satisfies PageServerLoad;

export const actions = {
  markRead: async ({ locals }) => {
    const actor = await adviserActor(locals);
    const result = await markOwnNoticesRead({ actor });

    if ("failure" in result) {
      return fail(ojtFailureStatus(result.failure), {
        message: result.failure.message,
      });
    }

    return {
      notice: "The notices are marked as read.",
      unchanged: result.value.marked === 0,
    };
  },
} satisfies Actions;
