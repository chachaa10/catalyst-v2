import {
  saveSearchAction,
  toggleBookmarkAction,
  updateSearchFromPostingsAction,
} from "#lib/server/student/recruitment/discovery/actions.server.ts";
import { loadExploreData } from "#lib/server/student/recruitment/discovery/load.server.ts";

import type { Actions, PageServerLoad } from "./$types";

export const load = (async ({ locals, url }) =>
  await loadExploreData(url, locals)) satisfies PageServerLoad;

export const actions = {
  saveSearch: async (event) => await saveSearchAction(event),
  toggleBookmark: async (event) => await toggleBookmarkAction(event),
  updateSearch: async (event) => await updateSearchFromPostingsAction(event),
} satisfies Actions;
