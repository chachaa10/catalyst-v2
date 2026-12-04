import { requireDataActor } from "@/routes/(employer)/employer/employer-action.server.js";
import { readPostings } from "@/routes/(employer)/employer/employer-reads.server.js";

import type { RequestHandler } from "./$types";

export const GET: RequestHandler = async ({ locals, url }) => {
  const actor = await requireDataActor(locals, url);
  const search = (url.searchParams.get("search") ?? "").trim();

  return Response.json(await readPostings(actor, search), {
    headers: { "cache-control": "private, no-store" },
  });
};
