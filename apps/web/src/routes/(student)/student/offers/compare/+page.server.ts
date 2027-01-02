import { loadOfferComparePageData } from "#lib/server/student/recruitment/offers/load.server.ts";
import { requireStudent } from "#lib/server/student/session.server.ts";

import type { PageServerLoad } from "./$types";

export const load = (async ({ locals, url }) => {
  await requireStudent(locals);

  const deferred = (async () => await loadOfferComparePageData(locals, url))();

  return { deferred };
}) satisfies PageServerLoad;
