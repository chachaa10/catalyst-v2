import { error } from "@sveltejs/kit";

import { actorForRequest } from "#lib/server/ojt/actor.server.js";
import {
  getReviewRequest,
  requireOjt,
} from "#lib/server/ojt/gateway.server.js";

import type { RequestHandler } from "./$types";

/** The interactive refresh for one request. Never a shared cache. */
export const GET: RequestHandler = async ({ locals, params, url }) => {
  const actor = await actorForRequest(locals.session, "auditor");
  if (actor.assignmentId !== url.searchParams.get("assignment")) {
    error(403, "The active role changed. Reopen the request.");
  }
  const request = requireOjt(
    await getReviewRequest({ actor, caseId: params.id })
  );
  return Response.json(request, {
    headers: { "cache-control": "private, no-store" },
  });
};
