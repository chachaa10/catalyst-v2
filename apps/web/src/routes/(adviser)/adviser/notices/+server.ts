import { error } from "@sveltejs/kit";

import {
  listOwnNoticesFor,
  readOwnNoticeCounts,
} from "#lib/server/ojt/notices.server.js";

import { adviserActor } from "../adviser-request.server.js";
import type { RequestHandler } from "./$types";

/** A private, actor-scoped refresh for the notices shown on Adviser Home. */
export const GET: RequestHandler = async ({ locals, url }) => {
  const actor = await adviserActor(locals);
  if (url.searchParams.get("assignment") !== actor.assignmentId) {
    error(403, "The active role changed. Reopen Adviser Home.");
  }

  const [notices, counts] = await Promise.all([
    listOwnNoticesFor({ actor, limit: 5 }),
    readOwnNoticeCounts({ actor }),
  ]);

  if (!notices.ok) {
    error(500, notices.failure.message);
  }
  if (!counts.ok) {
    error(500, counts.failure.message);
  }

  return Response.json(
    { notices: notices.value, unread: counts.value.unread },
    { headers: { "cache-control": "private, no-store" } }
  );
};
