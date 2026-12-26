import { reviewDecisionAction } from "#lib/server/representative/applications/actions.server.ts";
import { loadRepresentativeApplicationDetail } from "#lib/server/representative/applications/load.server.ts";
import {
  decideOfferExtensionAction,
  issueOfferAction,
  reissueOfferAction,
  withdrawOfferAction,
} from "#lib/server/representative/applications/offer-actions.server.ts";

import type { Actions, PageServerLoad } from "./$types";

export const load = (async ({ locals, params }) =>
  await loadRepresentativeApplicationDetail(
    locals,
    params.application
  )) satisfies PageServerLoad;

export const actions = {
  approveExtension: async (event) =>
    await decideOfferExtensionAction(event, "approve"),
  denyExtension: async (event) =>
    await decideOfferExtensionAction(event, "deny"),
  issueOffer: async (event) => await issueOfferAction(event),
  reject: async (event) => await reviewDecisionAction(event, "rejected"),
  reissueOffer: async (event) => await reissueOfferAction(event),
  shortlist: async (event) => await reviewDecisionAction(event, "shortlisted"),
  startReview: async (event) =>
    await reviewDecisionAction(event, "under_review"),
  withdrawOffer: async (event) => await withdrawOfferAction(event),
} satisfies Actions;
