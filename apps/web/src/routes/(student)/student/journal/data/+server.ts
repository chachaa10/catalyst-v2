import { actorForRequest } from "#lib/server/ojt/actor.server.js";
import { listOwnJournal } from "#lib/server/ojt/gateway.server.js";

import type { RequestHandler } from "./$types";

export const GET: RequestHandler = async ({ locals, url }) => {
  const actor = await actorForRequest(locals.session, "student");

  if (actor.assignmentId !== url.searchParams.get("assignment")) {
    return new Response("The active role changed. Reopen the journal.", {
      status: 403,
    });
  }

  const journal = await listOwnJournal({ actor });

  const payload =
    "failure" in journal
      ? { failure: journal.failure, ok: false as const }
      : { ok: true as const, value: journal.value };

  return Response.json(payload, {
    headers: { "cache-control": "private, no-store" },
  });
};
