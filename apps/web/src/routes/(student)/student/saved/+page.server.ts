import {
  deleteSavedSearchAction,
  removeBookmarkAction,
  renameSavedSearchAction,
  updateSavedSearchAction,
} from "#lib/server/student/recruitment/discovery/actions.server.ts";
import { loadSavedPageData } from "#lib/server/student/recruitment/discovery/load.server.ts";
import { requireStudent } from "#lib/server/student/session.server.ts";

import type { Actions, PageServerLoad } from "./$types";

export const load = (async ({ locals }) => {
  await requireStudent(locals);

  const deferred = (async () => await loadSavedPageData(locals))();

  return { deferred };
}) satisfies PageServerLoad;

export const actions = {
  deleteSavedSearch: async (event) => await deleteSavedSearchAction(event),
  removeBookmark: async (event) => await removeBookmarkAction(event),
  renameSavedSearch: async (event) => await renameSavedSearchAction(event),
  updateSavedSearch: async (event) => await updateSavedSearchAction(event),
} satisfies Actions;
