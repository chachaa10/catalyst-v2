import { listCompanies } from "@catalyst-v2/core/organizations";

import { runtime } from "#lib/server/runtime.server.js";

import type { PageServerLoad } from "./$types";

const statuses = ["pending", "approved", "rejected", "suspended"] as const;

type CompanyStatusFilter = (typeof statuses)[number];

const toStatus = (value: string): CompanyStatusFilter | undefined =>
  statuses.find((status) => status === value);

export const load = (async ({ parent, url }) => {
  const { actor } = await parent();
  const search = (url.searchParams.get("search") ?? "").trim();
  const status = toStatus(url.searchParams.get("status") ?? "");
  const companies = await runtime.runPromise(
    listCompanies({ actor, search, status })
  );
  return { companies, search, status: status ?? "" };
}) satisfies PageServerLoad;
