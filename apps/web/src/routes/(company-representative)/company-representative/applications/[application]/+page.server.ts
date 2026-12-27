import {
  approveRescheduleAction,
  bulkReviewAction,
  cancelInterviewAction,
  changeInterviewAction,
  declineRescheduleAction,
  proposeAlternativeAction,
  recordAttendanceAction,
  reviewDecisionAction,
  scheduleInterviewAction,
} from "#lib/server/representative/applications/actions.server.ts";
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
  approveReschedule: async (event) => await approveRescheduleAction(event),
  bulkDecision: async (event) => await bulkReviewAction(event),
  cancelInterview: async (event) => await cancelInterviewAction(event),
  changeInterview: async (event) => await changeInterviewAction(event),
  declineReschedule: async (event) => await declineRescheduleAction(event),
  proposeAlternative: async (event) => await proposeAlternativeAction(event),
  recordAttendance: async (event) => await recordAttendanceAction(event),
  reject: async (event) => await reviewDecisionAction(event, "rejected"),
  reissueOffer: async (event) => await reissueOfferAction(event),
  scheduleInterview: async (event) => await scheduleInterviewAction(event),
  shortlist: async (event) => await reviewDecisionAction(event, "shortlisted"),
  startReview: async (event) =>
    await reviewDecisionAction(event, "under_review"),
  withdrawOffer: async (event) => await withdrawOfferAction(event),
} satisfies Actions;
