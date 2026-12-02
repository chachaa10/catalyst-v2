import { requireDataActor } from "../../employer-action.server.js";
import { readCompany } from "../../employer-reads.server.js";
import type { RequestHandler } from "./$types";

export const GET: RequestHandler = async ({ locals, url }) => {
  const actor = await requireDataActor(locals, url);
  return Response.json(await readCompany(actor), {
    headers: { "cache-control": "private, no-store" },
  });
};
