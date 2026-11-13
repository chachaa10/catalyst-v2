import { listCompanies } from "@catalyst-v2/core/organizations";
import type { RequestEvent } from "@sveltejs/kit";

import { loadAdminActor } from "../../../lib/server/admin-actor";
import { runtime } from "../../../lib/server/runtime.server";

export const load = async ({ request, url }: RequestEvent) => {
  const { actor } = await loadAdminActor(request.headers);
  const search = (url.searchParams.get("search") ?? "").trim();
  const statusParam = url.searchParams.get("status") ?? "";
  const status =
    statusParam === "pending" ||
    statusParam === "approved" ||
    statusParam === "rejected" ||
    statusParam === "suspended"
      ? statusParam
      : undefined;
  const companies = await runtime.runPromise(
    listCompanies({ actor, search, status })
  );
  return { companies, search, status: status ?? "" };
};
