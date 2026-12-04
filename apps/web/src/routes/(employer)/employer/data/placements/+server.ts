import { requireDataActor } from "@/routes/(employer)/employer/employer-action.server.js";
import { readPlacements } from "@/routes/(employer)/employer/employer-reads.server.js";

import type { RequestHandler } from "./$types";

export const GET: RequestHandler = async ({ locals, url }) => {
  const actor = await requireDataActor(locals, url);
  const search = (url.searchParams.get("search") ?? "").trim();

  return Response.json(await readPlacements(actor, search), {
    headers: { "cache-control": "private, no-store" },
  });
};
