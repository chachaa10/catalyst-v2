import { actorForRequest } from "#lib/server/ojt/actor.server.js";
import {
  getOwnHours,
  listOwnWarWeeks,
} from "#lib/server/ojt/gateway.server.js";

import type { RequestHandler } from "./$types";

/** A private read for the weekly report query. Never served from a shared cache. */
export const GET: RequestHandler = async ({ locals, url }) => {
  const actor = await actorForRequest(locals.session, "student");
  if (actor.assignmentId !== url.searchParams.get("assignment")) {
    return new Response("The active role changed. Reopen the weeks.", {
      status: 403,
    });
  }

  const [hours, weeks] = await Promise.all([
    getOwnHours({ actor }),
    listOwnWarWeeks({ actor }),
  ]);

  return Response.json(
    {
      hours: hours.ok
        ? { ok: true, value: hours.value }
        : { ok: false, failure: hours.failure },
      weeks: weeks.ok
        ? { ok: true, value: weeks.value }
        : { ok: false, failure: weeks.failure },
    },
    { headers: { "cache-control": "private, no-store" } }
  );
};
