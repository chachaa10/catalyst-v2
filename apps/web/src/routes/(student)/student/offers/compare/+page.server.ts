import { loadOfferComparePageData } from "#lib/server/student/recruitment/offers/load.server.ts";

import type { PageServerLoad } from "./$types";

export const load = (async ({ locals, url }) =>
  await loadOfferComparePageData(locals, url)) satisfies PageServerLoad;
