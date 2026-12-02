import { error } from "@sveltejs/kit";

import { actorForRequest } from "#lib/server/ojt/actor.server.js";
import {
  getOwnClearance,
  getOwnFolderDraft,
} from "#lib/server/ojt/gateway.server.js";

import type { RequestHandler } from "./$types";

/** The folder state after a save, removal, or send. One private query key. */
export const GET: RequestHandler = async ({ locals, url }) => {
  const actor = await actorForRequest(locals.session, "student");
  if (actor.assignmentId !== url.searchParams.get("assignment")) {
    error(403, "The active role changed. Reopen the initial folder.");
  }
  const [clearance, draft] = await Promise.all([
    getOwnClearance({ actor }),
    getOwnFolderDraft({ actor }),
  ]);
  return Response.json(
    { clearance, draft },
    { headers: { "cache-control": "private, no-store" } }
  );
};
