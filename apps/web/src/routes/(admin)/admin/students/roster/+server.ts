import { error } from "@sveltejs/kit";

import { requireAdmin } from "#lib/server/admin.server.ts";
import { loadRoster } from "@/routes/admin/students/roster.server.js";

import type { RequestHandler } from "./$types";

export const GET: RequestHandler = async ({ request, url }) => {
  const { actor } = await requireAdmin(request.headers);

  if (actor.assignmentId !== url.searchParams.get("assignment")) {
    error(403, "The active role changed. Reopen the roster.");
  }

  return Response.json(await loadRoster(request), {
    headers: { "cache-control": "private, no-store" },
  });
};
