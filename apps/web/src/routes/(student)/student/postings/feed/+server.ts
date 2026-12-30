import { loadPostingsFeed } from "#lib/server/student/recruitment/discovery/load.server.ts";

import type { RequestHandler } from "./$types";

export const GET: RequestHandler = async ({ locals, url }) => {
  const outcome = await loadPostingsFeed(url, locals);

  if (!outcome.ok) {
    return Response.json({ message: outcome.message }, { status: 503 });
  }

  return Response.json(outcome.value);
};
