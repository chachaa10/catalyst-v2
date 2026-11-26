import { fail } from "@sveltejs/kit";

import { actorForRequest } from "#lib/server/ojt/actor.server.js";
import {
  getOwnCompany,
  listCompanyPlacements,
} from "#lib/server/ojt/gateway.server.js";
import {
  listCompanyApplications,
  listOwnPostings,
} from "#lib/server/ojt/marketplace.server.js";
import {
  listOwnNoticesFor,
  markOwnNoticesRead,
  readOwnNoticeCounts,
} from "#lib/server/ojt/notices.server.js";
import { ojtFailureStatus } from "#lib/server/ojt/result.server.js";

import type { Actions, PageServerLoad } from "./$types";

export const load = (async ({ parent }) => {
  const { actor } = await parent();

  const [company, postings, applications, placements, notices, counts] =
    await Promise.all([
      getOwnCompany({ actor }),
      listOwnPostings({ actor, search: "" }),
      listCompanyApplications({ actor, search: "" }),
      listCompanyPlacements({ actor, search: "" }),
      listOwnNoticesFor({ actor, limit: 5 }),
      readOwnNoticeCounts({ actor }),
    ]);

  return {
    applications,
    company,
    counts: counts.ok ? counts.value : { failed: 0, unread: 0 },
    notices,
    placements,
    postings,
  };
}) satisfies PageServerLoad;

export const actions = {
  markRead: async ({ locals }) => {
    const actor = await actorForRequest(locals.session, "employer");
    const result = await markOwnNoticesRead({ actor });

    if (!result.ok) {
      return fail(ojtFailureStatus(result.failure), {
        message: result.failure.message,
      });
    }

    return { notice: "The notices are marked as read." };
  },
} satisfies Actions;
