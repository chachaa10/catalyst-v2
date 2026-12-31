import { requireAdmin } from "#lib/server/admin.server.ts";
import {
  changeBroadcastEmail,
  loadBroadcasts,
  submitArchive,
  submitBroadcast,
} from "#lib/server/broadcasts.server.ts";

import type { Actions, PageServerLoad } from "./$types";

export const load = (async ({ request }) => {
  const { actor } = await requireAdmin(request.headers);

  return await loadBroadcasts(actor);
}) satisfies PageServerLoad;

export const actions = {
  publish: async ({ request }) => {
    const { actor } = await requireAdmin(request.headers);

    return await submitBroadcast(actor, request, "publish");
  },
  schedule: async ({ request }) => {
    const { actor } = await requireAdmin(request.headers);

    return await submitBroadcast(actor, request, "schedule");
  },
  saveDraft: async ({ request }) => {
    const { actor } = await requireAdmin(request.headers);

    return await submitBroadcast(actor, request, "draft");
  },
  archive: async ({ request }) => {
    const { actor } = await requireAdmin(request.headers);

    return await submitArchive(actor, request);
  },
  email: async ({ request }) => {
    const { actor } = await requireAdmin(request.headers);

    return await changeBroadcastEmail(actor, request);
  },
} satisfies Actions;
