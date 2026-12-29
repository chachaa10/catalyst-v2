import { pageOf } from "#lib/server/admin-load.server.ts";
import { changePef, loadPefPage } from "#lib/server/ojt/pef.server.ts";
import { requireStudent } from "#lib/server/student/session.server.ts";

import type { Actions, PageServerLoad } from "./$types";

export const load = (async ({ locals, params, url }) => {
  const actor = await requireStudent(locals);

  return await loadPefPage(
    actor,
    params.placement,
    pageOf(url.searchParams.get("history"))
  );
}) satisfies PageServerLoad;

export const actions = {
  record: async ({ locals, params, request }) => {
    const actor = await requireStudent(locals);

    return await changePef(actor, params.placement, request);
  },
} satisfies Actions;
