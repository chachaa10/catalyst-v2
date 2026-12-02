import {
  listAdviserClearances,
  listAdviserNarratives,
  listAdviserPlacements,
} from "#lib/server/ojt/gateway.server.js";

import type { PageServerLoad } from "./$types";

export const load = (async ({ depends, parent }) => {
  depends("app:adviser");
  const { actor } = await parent();

  const [placements, clearances, narratives] = await Promise.all([
    listAdviserPlacements({ actor }),
    listAdviserClearances({ actor }),
    listAdviserNarratives({ actor }),
  ]);

  return { clearances, narratives, placements };
}) satisfies PageServerLoad;
