import { fail } from "@sveltejs/kit";

import { withoutBracketHint } from "#lib/feedback/action-toast.ts";
import { actorForRequest } from "#lib/server/ojt/actor.server.js";
import { markOwnNoticesRead } from "#lib/server/ojt/notices.server.js";
import { ojtFailureStatus } from "#lib/server/ojt/result.server.js";

import type { Actions, PageServerLoad } from "./$types";
import { loadStudentHome } from "./home.server.js";

/**
 * STU-WF-001 to STU-WF-004 overview.
 * One batched request-scoped read feeds every card. No session or actor is
 * read twice, and each card keeps its own failure state.
 */
export const load = (async ({ parent }) => {
  const { actor } = await parent();
  const home = await loadStudentHome(actor);

  return {
    ...home,
    scope: {
      assignmentId: actor.assignmentId,
      role: actor.role,
      userId: actor.userId,
    },
  };
}) satisfies PageServerLoad;

export const actions = {
  markRead: async ({ locals }) => {
    const actor = await actorForRequest(locals.session, "student");
    const result = await markOwnNoticesRead({ actor });

    if (!result.ok) {
      return fail(ojtFailureStatus(result.failure), {
        message: result.failure.message,
      });
    }

    if (result.value.marked === 0) {
      return {
        notice: withoutBracketHint("No unread notices. Nothing changed."),
        unchanged: true,
      };
    }

    return { notice: withoutBracketHint("The notices are marked as read.") };
  },
} satisfies Actions;
