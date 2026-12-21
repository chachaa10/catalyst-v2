import { loadAnnouncementsList } from "#lib/server/student/announcements/load.server.ts";
import {
  announcementListHref,
  parseAnnouncementListQuery,
} from "#lib/server/student/announcements/query.server.ts";

import type { PageServerLoad } from "./$types";

export const load = (async ({ parent, url }) => {
  const { actor } = await parent();
  const query = parseAnnouncementListQuery(url);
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
}) satisfies PageServerLoad;
