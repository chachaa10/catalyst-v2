import { fail } from "@sveltejs/kit";

import { actorForRequest } from "#lib/server/ojt/actor.server.js";
import {
  getOwnClearance,
  getOwnHours,
  getOwnPlacement,
  listOwnWarWeeks,
  listSectionAnnouncements,
} from "#lib/server/ojt/gateway.server.js";
import {
  listOwnNoticesFor,
  markOwnNoticesRead,
  readOwnNoticeCounts,
} from "#lib/server/ojt/notices.server.js";
import { ojtFailureStatus } from "#lib/server/ojt/result.server.js";

import type { Actions, PageServerLoad } from "./$types";

/**
 * STU-WF-001 to STU-WF-004 overview.
 * Every read fails closed on its own, so one missing step does not hide the
 * rest of the record.
 */
export const load = (async ({ parent }) => {
  const { actor } = await parent();

  const [
    clearance,
    hours,
    placement,
    warWeeks,
    announcements,
    notices,
    counts,
  ] = await Promise.all([
    getOwnClearance({ actor }),
    getOwnHours({ actor }),
    getOwnPlacement({ actor }),
    listOwnWarWeeks({ actor }),
    listSectionAnnouncements({ actor }),
    listOwnNoticesFor({ actor, limit: 5 }),
    readOwnNoticeCounts({ actor }),
  ]);

  return {
    announcements,
    clearance,
    counts: counts.ok ? counts.value : { failed: 0, unread: 0 },
    hours,
    notices,
    placement,
    warWeeks,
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

    return { notice: "The notices are marked as read." };
  },
} satisfies Actions;
