import { requireDataActor } from "@/routes/(employer)/employer/employer-action.server.js";
import { readApplication } from "@/routes/(employer)/employer/employer-reads.server.js";

import type { RequestHandler } from "./$types";

export const GET: RequestHandler = async ({ locals, params, url }) => {
  const actor = await requireDataActor(locals, url);

  return Response.json(await readApplication(actor, params.id), {
    headers: { "cache-control": "private, no-store" },
  });
};
