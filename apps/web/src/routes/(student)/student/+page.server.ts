import {
  getOwnClearance,
  getOwnHours,
  getOwnPlacement,
  listOwnWarWeeks,
  listSectionAnnouncements,
} from "#lib/server/ojt/gateway.server.js";

import type { PageServerLoad } from "./$types";

/**
 * STU-WF-001 to STU-WF-004 overview.
 * Every read fails closed on its own, so one missing step does not hide the
 * rest of the record.
 */
export const load = (async ({ parent }) => {
  const { actor } = await parent();

  const [clearance, hours, placement, warWeeks, announcements] =
    await Promise.all([
      getOwnClearance({ actor }),
      getOwnHours({ actor }),
      getOwnPlacement({ actor }),
      listOwnWarWeeks({ actor }),
      listSectionAnnouncements({ actor }),
    ]);

  return { announcements, clearance, hours, placement, warWeeks };
}) satisfies PageServerLoad;
