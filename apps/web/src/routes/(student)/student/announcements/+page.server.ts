import { changeBroadcastEmail } from "#lib/server/broadcasts.server.ts";
import { loadAnnouncementsList } from "#lib/server/student/announcements/load.server.ts";
import {
  announcementListHref,
  parseAnnouncementListQuery,
} from "#lib/server/student/announcements/query.server.ts";
import { requireStudent } from "#lib/server/student/session.server.ts";

import type { Actions, PageServerLoad } from "./$types";

export const load = (async ({ parent, url }) => {
  const { actor } = await parent();
  const query = parseAnnouncementListQuery(url);

  const deferred = (async () => {
    const result = await loadAnnouncementsList(actor, query);

    return {
      filters: {
        audience: query.audience,
        q: query.q,
        view: query.view,
      },
      result,
      retryHref: announcementListHref(query),
    };
  })();

  return { deferred };
}) satisfies PageServerLoad;

export const actions = {
  email: async ({ locals, request }) =>
    await changeBroadcastEmail(await requireStudent(locals), request),
} satisfies Actions;
