import { loadRoleHome } from "#lib/features/role-home/role-home.server.ts";
import {
  loadBroadcasts,
  submitBroadcast,
  changeBroadcastEmail,
} from "#lib/server/broadcasts.server.ts";

import type { Actions, PageServerLoad } from "./$types";

export const load = (async ({ locals }) => {
  const { actor } = await loadRoleHome(locals.session, "adviser");

  return await loadBroadcasts(actor);
}) satisfies PageServerLoad;

export const actions = {
  publish: async ({ locals, request }) => {
    const { actor } = await loadRoleHome(locals.session, "adviser");

    return await submitBroadcast(actor, request);
  },
  email: async ({ locals, request }) => {
    const { actor } = await loadRoleHome(locals.session, "adviser");

    return await changeBroadcastEmail(actor, request);
  },
} satisfies Actions;
