import { listCases } from "@catalyst-v2/core/verification";
import type { RequestEvent } from "@sveltejs/kit";

import { loadAdminActor } from "../../../lib/server/admin-actor";
import { runtime } from "../../../lib/server/runtime.server";

export const load = async ({ request, url }: RequestEvent) => {
  const { actor } = await loadAdminActor(request.headers);
  const search = (url.searchParams.get("search") ?? "").trim();
  const statusParam = url.searchParams.get("status") ?? "";
  const status =
    statusParam === "draft" ||
    statusParam === "submitted" ||
    statusParam === "approved" ||
    statusParam === "rejected"
      ? statusParam
      : undefined;
  const cases = await runtime.runPromise(listCases({ actor, search, status }));
  return { cases, search, status: status ?? "" };
};
