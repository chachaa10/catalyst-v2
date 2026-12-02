import {
  listSectionAnnouncements,
  listSectionTemplates,
} from "#lib/server/ojt/gateway.server.js";

import type { PageServerLoad } from "./$types";

/**
 * The seven school templates and the adviser instructions.
 *
 * Cache policy: SvelteKit load owns this read. The screen has no interactive
 * fetch, so it gets fresh data on navigation and no client query or HTTP cache.
 */
export const load = (async ({ parent }) => {
  const { actor } = await parent();

  const [templates, announcements] = await Promise.all([
    listSectionTemplates({ actor }),
    listSectionAnnouncements({ actor }),
  ]);

  return { announcements, templates };
}) satisfies PageServerLoad;
