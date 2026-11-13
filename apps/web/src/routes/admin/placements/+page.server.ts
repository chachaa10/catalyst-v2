import { listPlacements } from "@catalyst-v2/core/placements";
import type { RequestEvent } from "@sveltejs/kit";

import { loadAdminActor } from "../../../lib/server/admin-actor";
import { runtime } from "../../../lib/server/runtime.server";

export const load = async ({ request, url }: RequestEvent) => {
  const { actor } = await loadAdminActor(request.headers);
  const search = (url.searchParams.get("search") ?? "").trim();
  const statusParam = url.searchParams.get("status") ?? "";
  const status =
    statusParam === "active" ||
    statusParam === "completed" ||
    statusParam === "ended"
      ? statusParam
      : undefined;
  const placements = await runtime.runPromise(
    listPlacements({ actor, search, status })
  );
  return { placements, search, status: status ?? "" };
};
