import { actorForRequest } from "#lib/server/ojt/actor.server.js";
import { listOwnJournal } from "#lib/server/ojt/gateway.server.js";

import type { RequestHandler } from "./$types";

/** A private read for the journal query. The adviser role is refused here. */
export const GET: RequestHandler = async ({ locals, url }) => {
  const actor = await actorForRequest(locals.session, "student");
  if (actor.assignmentId !== url.searchParams.get("assignment")) {
    return new Response("The active role changed. Reopen the journal.", {
      status: 403,
    });
  }

  const journal = await listOwnJournal({ actor });
  return Response.json(
    journal.ok
      ? { ok: true, value: journal.value }
      : { ok: false, failure: journal.failure },
    { headers: { "cache-control": "private, no-store" } }
  );
};
