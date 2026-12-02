import { listOwnDataRequests } from "@catalyst-v2/core/reporting";
import { error } from "@sveltejs/kit";

import { actorForRequest } from "#lib/server/ojt/actor.server.js";
import { requireOjt, runOjt } from "#lib/server/ojt/gateway.server.js";

import type { RequestHandler } from "./$types";

/** A private read for the request query. */
export const GET: RequestHandler = async ({ locals, url }) => {
  const actor = await actorForRequest(locals.session, "student");
  if (actor.assignmentId !== url.searchParams.get("assignment")) {
    error(403, "The active role changed. Reopen Data requests.");
  }
  const requests = requireOjt(
    await runOjt(listOwnDataRequests({ actor, now: new Date() }))
  );
  return Response.json(requests, {
    headers: { "cache-control": "private, no-store" },
  });
};
