import {
  listCompanies,
  listMemberships,
  listMoas,
} from "@catalyst-v2/core/organizations";
import { listCases } from "@catalyst-v2/core/verification";
import type { RequestEvent } from "@sveltejs/kit";

import { loadAdminActor } from "../../../lib/server/admin-actor";
import { runtime } from "../../../lib/server/runtime.server";

export const load = async ({ request, url }: RequestEvent) => {
  const { actor } = await loadAdminActor(request.headers);
  const search = (url.searchParams.get("search") ?? "").trim();
  const [companies, memberships, moas, cases] = await Promise.all([
    runtime.runPromise(listCompanies({ actor, search, status: "pending" })),
    runtime.runPromise(listMemberships({ actor, search, status: "pending" })),
    runtime.runPromise(listMoas({ actor, search, status: "pending" })),
    runtime.runPromise(listCases({ actor, search, status: "rejected" })),
  ]);
  return { cases, companies, memberships, moas, search };
};
