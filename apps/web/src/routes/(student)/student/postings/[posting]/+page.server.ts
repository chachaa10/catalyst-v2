import { setBookmarkOnPostingAction } from "#lib/server/student/recruitment/discovery/actions.server.ts";
import { loadPostingDetailData } from "#lib/server/student/recruitment/discovery/load.server.ts";

import type { Actions, PageServerLoad } from "./$types";

export const load = (async ({ locals, params, url }) =>
  await loadPostingDetailData(
    params.posting,
    url,
    locals
  )) satisfies PageServerLoad;

export const actions = {
  setBookmark: async (event) => await setBookmarkOnPostingAction(event),
} satisfies Actions;
