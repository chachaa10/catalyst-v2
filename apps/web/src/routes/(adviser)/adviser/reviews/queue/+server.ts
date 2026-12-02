import { error } from "@sveltejs/kit";

import { adviserActor } from "../../adviser-request.server.js";
import { loadReviewQueue } from "../queue.server.js";
import type { RequestHandler } from "./$types";

/**
 * A private refresh for the review queue. The scope names one role assignment
 * and one adviser, so a cached read never crosses actor or assignment lines.
 */
export const GET: RequestHandler = async ({ locals, url }) => {
  const actor = await adviserActor(locals);
  const assignment = url.searchParams.get("assignment");
  if (assignment !== actor.assignmentId) {
    error(403, "The active role changed. Reopen Reviews.");
  }

  return Response.json(await loadReviewQueue(actor), {
    headers: { "cache-control": "private, no-store" },
  });
};
