import { requireAdmin } from "#lib/server/admin.server.ts";
import {
  loadBroadcasts,
  submitBroadcast,
  changeBroadcastEmail,
} from "#lib/server/broadcasts.server.ts";

import type { Actions, PageServerLoad } from "./$types";

export const load = (async ({ request }) => {
  const { actor } = await requireAdmin(request.headers);

  return await loadBroadcasts(actor);
}) satisfies PageServerLoad;

export const actions = {
  publish: async ({ request }) => {
    const { actor } = await requireAdmin(request.headers);

    return await submitBroadcast(actor, request);
  },
  email: async ({ request }) => {
    const { actor } = await requireAdmin(request.headers);

    return await changeBroadcastEmail(actor, request);
  },
} satisfies Actions;
