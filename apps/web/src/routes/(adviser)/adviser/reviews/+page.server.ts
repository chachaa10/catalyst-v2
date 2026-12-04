import { parseReviewFilter } from "#lib/ojt/review-queue.js";
import { rememberAdviserActor } from "@/routes/(adviser)/adviser/adviser-request.server.js";

import type { PageServerLoad } from "./$types";
import { loadReviewQueue } from "./queue.server.js";

export const load = (async ({ depends, locals, parent, url }) => {
  depends("app:adviser");
  const { actor } = await parent();
  rememberAdviserActor(locals, actor);
  const queue = await loadReviewQueue(actor);

  return {
    filter: parseReviewFilter(url.searchParams),
    queue,
    scope: {
      assignmentId: actor.assignmentId,
      role: actor.role,
      userId: actor.userId,
    },
  };
}) satisfies PageServerLoad;
