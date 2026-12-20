import {
  discardDraftAction,
  saveDocuments,
  saveStep,
  submitRequestAction,
} from "#lib/server/student/recruitment/external/actions.server.ts";
import { loadExternalNew } from "#lib/server/student/recruitment/external/load.server.ts";

import type { Actions, PageServerLoad } from "./$types";

export const load = (async ({ locals, url }) =>
  await loadExternalNew(url, locals)) satisfies PageServerLoad;

export const actions = {
  discard: async (event) => await discardDraftAction(event),
  saveDocuments: async (event) => await saveDocuments(event),
  saveStep: async (event) => await saveStep(event),
  submit: async (event) => await submitRequestAction(event),
} satisfies Actions;
