import type { ApplicationStatus } from "@catalyst-v2/core/applications";
import { applicationStatuses } from "@catalyst-v2/core/applications";

import { listCompanyApplications } from "#lib/server/ojt/marketplace.server.js";

import type { PageServerLoad } from "./$types";

const toStatus = (value: string): ApplicationStatus | undefined =>
  applicationStatuses.find((status) => status === value);

export const load = (async ({ parent, url }) => {
  const { actor } = await parent();
  const search = (url.searchParams.get("search") ?? "").trim();
  const status = toStatus(url.searchParams.get("status") ?? "");

  return {
    applications: await listCompanyApplications({ actor, search, status }),
    search,
    status: status ?? "",
  };
}) satisfies PageServerLoad;
