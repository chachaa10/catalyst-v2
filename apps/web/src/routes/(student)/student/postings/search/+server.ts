import { error } from "@sveltejs/kit";

import { actorForRequest } from "#lib/server/ojt/actor.server.js";

import { loadPostingBoard } from "../postings.server.js";
import type { RequestHandler } from "./$types";

/** The interactive posting search. Private to the student and role scope. */
export const GET: RequestHandler = async ({ locals, url }) => {
  const actor = await actorForRequest(locals.session, "student");
  if (actor.assignmentId !== url.searchParams.get("assignment")) {
    error(403, "The active role changed. Reopen Find a company.");
  }
  const search = (url.searchParams.get("search") ?? "").trim();
  return Response.json(await loadPostingBoard(actor, search), {
    headers: { "cache-control": "private, no-store" },
  });
};
