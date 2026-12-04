import { requireDataActor } from "@/routes/(employer)/employer/employer-action.server.js";
import { readNotices } from "@/routes/(employer)/employer/employer-reads.server.js";

import type { RequestHandler } from "./$types";

export const GET: RequestHandler = async ({ locals, url }) => {
  const actor = await requireDataActor(locals, url);

  return Response.json(await readNotices(actor), {
    headers: { "cache-control": "private, no-store" },
  });
};
