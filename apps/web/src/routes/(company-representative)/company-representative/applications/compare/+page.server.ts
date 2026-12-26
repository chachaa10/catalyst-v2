import { loadRepresentativeApplicationCompare } from "#lib/server/representative/applications/load.server.ts";

import type { PageServerLoad } from "./$types";

export const load = (async ({ locals, url }) =>
  await loadRepresentativeApplicationCompare(
    locals,
    url
  )) satisfies PageServerLoad;
