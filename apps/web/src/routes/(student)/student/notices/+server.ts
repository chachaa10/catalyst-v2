import { error } from "@sveltejs/kit";

import { actorForRequest } from "#lib/server/ojt/actor.server.js";
import { loadOwnNoticeBoard } from "@/routes/(student)/student/home.server.js";

import type { RequestHandler } from "./$types";

export const GET: RequestHandler = async ({ locals, url }) => {
  const actor = await actorForRequest(locals.session, "student");

  if (actor.assignmentId !== url.searchParams.get("assignment")) {
    error(403, "The active role changed. Reopen Student Home.");
  }

  return Response.json(await loadOwnNoticeBoard(actor), {
    headers: { "cache-control": "private, no-store" },
  });
};
