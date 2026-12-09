import { error } from "@sveltejs/kit";

import { actorForRequest } from "#lib/server/ojt/actor.server.js";
import { loadPostingBoard } from "@/routes/(student)/student/postings/postings.server.js";

import type { RequestHandler } from "./$types";

export const GET: RequestHandler = async ({ locals, url }) => {
  const actor = await actorForRequest(locals.session, "student");

  if (actor.assignmentId !== url.searchParams.get("assignment")) {
    error(403, "The active role changed. Reopen Find a company.");
  }

  const search = (url.searchParams.get("search") ?? "").trim();
  const programScope = url.searchParams.get("scope") === "all" ? "all" : "mine";

  return Response.json(await loadPostingBoard(actor, search, programScope), {
    headers: { "cache-control": "private, no-store" },
  });
};
