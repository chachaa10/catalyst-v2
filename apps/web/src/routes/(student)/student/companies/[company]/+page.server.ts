import { loadCompanyProfileData } from "#lib/server/student/recruitment/discovery/load.server.ts";

import type { PageServerLoad } from "./$types";

export const load = (async ({ locals, params }) =>
  await loadCompanyProfileData(
    params.company,
    locals
  )) satisfies PageServerLoad;
