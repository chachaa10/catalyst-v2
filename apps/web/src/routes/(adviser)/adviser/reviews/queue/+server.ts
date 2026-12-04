import { error } from "@sveltejs/kit";

import { adviserActor } from "@/routes/(adviser)/adviser/adviser-request.server.js";
import { loadReviewQueue } from "@/routes/(adviser)/adviser/reviews/queue.server.js";

import type { RequestHandler } from "./$types";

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
