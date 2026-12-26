import { bulkReviewAction } from "#lib/server/representative/applications/actions.server.ts";
import { loadRepresentativeApplications } from "#lib/server/representative/applications/load.server.ts";

import type { Actions, PageServerLoad } from "./$types";

export const load = (async ({ locals, url }) =>
  await loadRepresentativeApplications(locals, url)) satisfies PageServerLoad;

export const actions = {
  bulk: async (event) => await bulkReviewAction(event),
} satisfies Actions;
