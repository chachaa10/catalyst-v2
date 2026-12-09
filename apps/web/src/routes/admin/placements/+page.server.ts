import { listPlacements } from "@catalyst-v2/core/placements";

import { loadAdminActor } from "@/lib/server/admin-actor";
import { requirePermission } from "@/lib/server/permission";
import { runtime } from "@/lib/server/runtime.server";

import type { PageServerLoad } from "./$types";

export const load = (async ({ request, url }) => {
  const { actor } = await loadAdminActor(request.headers);
  await requirePermission({
    action: "read",
    actor,
    resource: "placement",
    targetType: "placement",
  });
  const search = (url.searchParams.get("search") ?? "").trim();
  const statusParam = url.searchParams.get("status") ?? "";

  const status =
    statusParam === "active" ||
    statusParam === "completed" ||
    statusParam === "ended"
      ? statusParam
      : undefined;

  const placements = await runtime.runPromise(
    status === undefined
      ? listPlacements({ actor, search })
      : listPlacements({ actor, search, status })
  );

  return {
    placements,
    search,
    status: status ?? "",
  };
}) satisfies PageServerLoad;
