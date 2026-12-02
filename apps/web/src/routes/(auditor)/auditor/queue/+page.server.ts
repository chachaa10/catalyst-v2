import { listAuditorQueue } from "#lib/server/ojt/gateway.server.js";

import type { PageServerLoad } from "./$types";
import type { ReviewScope } from "./[id]/review.js";

/** AUD-WF-003. An auditor claims one request. The first claim wins. */
export const load = (async ({ parent, url }) => {
  const { actor, user } = await parent();
  const search = (url.searchParams.get("search") ?? "").trim();
  const scope: ReviewScope = {
    assignmentId: actor.assignmentId,
    role: actor.role,
    userId: actor.userId,
    userName: user?.name ?? "You",
  };

  return {
    conflictDeclared: url.searchParams.get("conflict") === "1",
    queue: await listAuditorQueue({ actor, search }),
    scope,
    search,
  };
}) satisfies PageServerLoad;
