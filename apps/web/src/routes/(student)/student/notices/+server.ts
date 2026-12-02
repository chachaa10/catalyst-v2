import { error } from "@sveltejs/kit";

import { actorForRequest } from "#lib/server/ojt/actor.server.js";

import { loadOwnNoticeBoard } from "../home.server.js";
import type { RequestHandler } from "./$types";

/** The private notice board refresh. It never uses a shared HTTP cache. */
export const GET: RequestHandler = async ({ locals, url }) => {
  const actor = await actorForRequest(locals.session, "student");
  if (actor.assignmentId !== url.searchParams.get("assignment")) {
    error(403, "The active role changed. Reopen Student Home.");
  }
  return Response.json(await loadOwnNoticeBoard(actor), {
    headers: { "cache-control": "private, no-store" },
  });
};
