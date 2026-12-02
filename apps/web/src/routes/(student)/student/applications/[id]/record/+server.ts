import { error } from "@sveltejs/kit";

import { actorForRequest } from "#lib/server/ojt/actor.server.js";
import {
  getOwnApplication,
  ojtFailureStatus,
} from "#lib/server/ojt/marketplace.server.js";

import type { RequestHandler } from "./$types";

/** The own application record, refreshed for one keyed TanStack Query. */
export const GET: RequestHandler = async ({ locals, params, url }) => {
  const actor = await actorForRequest(locals.session, "student");
  if (actor.assignmentId !== url.searchParams.get("assignment")) {
    error(403, "The active role changed. Reopen the application.");
  }
  const result = await getOwnApplication({
    actor,
    applicationId: params.id,
  });
  if (!result.ok) {
    error(ojtFailureStatus(result.failure), result.failure.message);
  }
  return Response.json(
    { application: result.value, offerId: result.value.offerId },
    { headers: { "cache-control": "private, no-store" } }
  );
};
