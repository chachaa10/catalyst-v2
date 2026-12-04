import {
  listSectionAnnouncements,
  listSectionTemplates,
} from "#lib/server/ojt/gateway.server.js";

import type { PageServerLoad } from "./$types";

export const load = (async ({ parent }) => {
  const { actor } = await parent();

  const [templates, announcements] = await Promise.all([
    listSectionTemplates({ actor }),
    listSectionAnnouncements({ actor }),
  ]);

  return { announcements, templates };
}) satisfies PageServerLoad;
