import {
  readApplications,
  toApplicationStatus,
} from "@/routes/(employer)/employer/employer-reads.server.js";
import { employerScopeOf } from "@/routes/(employer)/employer/employer-scope.js";

import type { PageServerLoad } from "./$types";

export const load = (async ({ parent, url }) => {
  const { actor } = await parent();
  const search = (url.searchParams.get("search") ?? "").trim();
  const status = toApplicationStatus(url.searchParams.get("status") ?? "");

  return {
    ...(await readApplications(actor, search, status)),
    scope: employerScopeOf(actor),
  };
}) satisfies PageServerLoad;
