import { loadRoleHome } from "#lib/features/role-home/role-home.server.ts";
import {
  loadCorrections,
  submitCorrection,
} from "#lib/server/correction-review.server.ts";

import type { Actions, PageServerLoad } from "./$types";

export const load: PageServerLoad = async ({ locals }) => {
  const { actor } = await loadRoleHome(locals.session, "auditor");
  const deferred = (async () => await loadCorrections(actor))();

  return { deferred };
};

export const actions = {
  default: async ({ request, locals }) => {
    const { actor } = await loadRoleHome(locals.session, "auditor");

    return await submitCorrection(actor, request);
  },
} satisfies Actions;
