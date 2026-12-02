import { requireDataActor } from "../../../employer-action.server.js";
import { readPosting } from "../../../employer-reads.server.js";
import type { RequestHandler } from "./$types";

export const GET: RequestHandler = async ({ locals, params, url }) => {
  const actor = await requireDataActor(locals, url);
  return Response.json(await readPosting(actor, params.id), {
    headers: { "cache-control": "private, no-store" },
  });
};
