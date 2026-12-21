import {
  confirmPlacementAction,
  withdrawAction,
} from "#lib/server/student/recruitment/external/actions.server.ts";
import { loadExternalDetail } from "#lib/server/student/recruitment/external/load.server.ts";

import type { Actions, PageServerLoad } from "./$types";

export const load = (async ({ locals, params }) =>
  await loadExternalDetail(params.request, locals)) satisfies PageServerLoad;

export const actions = {
  confirm: async (event) => await confirmPlacementAction(event),
  withdraw: async (event) => await withdrawAction(event),
} satisfies Actions;
