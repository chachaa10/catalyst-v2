import {
  confirmInterviewAction,
  rescheduleInterviewAction,
  respondAlternativeAction,
  withdrawApplicationAction,
} from "#lib/server/student/recruitment/applications/actions.server.ts";
import { loadApplicationDetailPageData } from "#lib/server/student/recruitment/applications/load.server.ts";

import type { Actions, PageServerLoad } from "./$types";

export const load = (async ({ locals, params }) =>
  await loadApplicationDetailPageData(
    locals,
    params.application
  )) satisfies PageServerLoad;

export const actions = {
  confirmInterview: async (event) => await confirmInterviewAction(event),
  rescheduleInterview: async (event) => await rescheduleInterviewAction(event),
  respondAlternative: async (event) => await respondAlternativeAction(event),
  withdraw: async (event) => await withdrawApplicationAction(event),
} satisfies Actions;
