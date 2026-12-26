import {
  acceptOfferAction,
  declineOfferAction,
  requestOfferExtensionAction,
} from "#lib/server/student/recruitment/offers/actions.server.ts";
import { loadOfferDetailPageData } from "#lib/server/student/recruitment/offers/load.server.ts";

import type { Actions, PageServerLoad } from "./$types";

export const load = (async ({ locals, params }) =>
  await loadOfferDetailPageData(locals, params.offer)) satisfies PageServerLoad;

export const actions = {
  acceptOffer: async (event) => await acceptOfferAction(event),
  declineOffer: async (event) => await declineOfferAction(event),
  requestExtension: async (event) => await requestOfferExtensionAction(event),
} satisfies Actions;
