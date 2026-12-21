import {
  submitApplicationAction,
  uploadApplyDocumentAction,
} from "#lib/server/student/recruitment/apply/actions.server.ts";
import { loadApplyPageData } from "#lib/server/student/recruitment/apply/load.server.ts";

import type { Actions, PageServerLoad } from "./$types";

export const load = (async ({ locals, params, url }) =>
  await loadApplyPageData(locals, params, url)) satisfies PageServerLoad;

export const actions = {
  submit: async (event) => await submitApplicationAction(event),
  uploadDocument: async (event) => await uploadApplyDocumentAction(event),
} satisfies Actions;
