import { error } from "@sveltejs/kit";

import { actorForRequest } from "#lib/server/ojt/actor.server.js";
import {
  listAuditorQueue,
  ojtFailureStatus,
} from "#lib/server/ojt/gateway.server.js";

import type { RequestHandler } from "./$types";

/** The interactive refresh for the queue. Never a shared cache. */
export const GET: RequestHandler = async ({ locals, url }) => {
  const actor = await actorForRequest(locals.session, "auditor");
  if (actor.assignmentId !== url.searchParams.get("assignment")) {
    error(403, "The active role changed. Reopen the queue.");
  }
  const queue = await listAuditorQueue({
    actor,
    search: (url.searchParams.get("search") ?? "").trim(),
  });
  if (!queue.ok) {
    error(ojtFailureStatus(queue.failure), queue.failure.message);
  }
  return Response.json(queue.value, {
    headers: { "cache-control": "private, no-store" },
  });
};
