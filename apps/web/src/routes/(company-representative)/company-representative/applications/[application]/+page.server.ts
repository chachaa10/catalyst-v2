import { reviewDecisionAction } from "#lib/server/representative/applications/actions.server.ts";
import { loadRepresentativeApplicationDetail } from "#lib/server/representative/applications/load.server.ts";

import type { Actions, PageServerLoad } from "./$types";

export const load = (async ({ locals, params }) =>
  await loadRepresentativeApplicationDetail(
    locals,
    params.application
  )) satisfies PageServerLoad;

export const actions = {
  reject: async (event) => await reviewDecisionAction(event, "rejected"),
  shortlist: async (event) => await reviewDecisionAction(event, "shortlisted"),
  startReview: async (event) =>
    await reviewDecisionAction(event, "under_review"),
} satisfies Actions;
