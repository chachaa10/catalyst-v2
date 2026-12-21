import { readDataRequests } from "@/routes/admin/data-requests/data-requests.server.js";
import { requestAdminActor } from "@/routes/admin/home.server.js";

import type { RequestEvent } from "./$types";

export const GET = async ({ locals, url }: RequestEvent) => {
  const actor = await requestAdminActor(locals);

  const rows = await readDataRequests(
    actor,
    url.searchParams.get("status") ?? ""
  );

  return Response.json(rows, {
    headers: { "cache-control": "private, no-store" },
  });
};
