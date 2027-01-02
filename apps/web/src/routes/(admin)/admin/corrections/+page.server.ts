import { requireAdmin } from "#lib/server/admin.server.ts";
import {
  loadCorrections,
  submitCorrection,
} from "#lib/server/correction-review.server.ts";

import type { Actions, PageServerLoad } from "./$types";

export const load: PageServerLoad = async ({ request }) => {
  const { actor } = await requireAdmin(request.headers);

  const deferred = (async () => await loadCorrections(actor))();

  return { deferred };
};

export const actions = {
  default: async ({ request }) => {
    const { actor } = await requireAdmin(request.headers);

    return await submitCorrection(actor, request);
  },
} satisfies Actions;
