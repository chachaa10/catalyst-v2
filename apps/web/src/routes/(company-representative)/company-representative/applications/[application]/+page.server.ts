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

import type { Actions, PageServerLoad } from "./$types";

export const load = (async ({ locals, params }) =>
  await loadRepresentativeApplicationDetail(
    locals,
    params.application
  )) satisfies PageServerLoad;

export const actions = {
  approveReschedule: async (event) => await approveRescheduleAction(event),
  bulkDecision: async (event) => await bulkReviewAction(event),
  cancelInterview: async (event) => await cancelInterviewAction(event),
  changeInterview: async (event) => await changeInterviewAction(event),
  declineReschedule: async (event) => await declineRescheduleAction(event),
  proposeAlternative: async (event) => await proposeAlternativeAction(event),
  recordAttendance: async (event) => await recordAttendanceAction(event),
  reject: async (event) => await reviewDecisionAction(event, "rejected"),
  scheduleInterview: async (event) => await scheduleInterviewAction(event),
  shortlist: async (event) => await reviewDecisionAction(event, "shortlisted"),
  startReview: async (event) =>
    await reviewDecisionAction(event, "under_review"),
} satisfies Actions;
