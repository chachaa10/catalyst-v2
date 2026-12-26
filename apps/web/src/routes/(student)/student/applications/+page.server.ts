import { withdrawApplicationAction } from "#lib/server/student/recruitment/applications/actions.server.ts";
import { loadApplicationsPageData } from "#lib/server/student/recruitment/applications/load.server.ts";
import { discardDraftAction } from "#lib/server/student/recruitment/apply/actions.server.ts";

import type { Actions, PageServerLoad } from "./$types";

export const load = (async ({ locals, url }) =>
  await loadApplicationsPageData(locals, url)) satisfies PageServerLoad;

export const actions = {
  discardDraft: async (event) => await discardDraftAction(event),
  withdraw: async (event) => await withdrawApplicationAction(event),
} satisfies Actions;
