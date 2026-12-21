import { error } from "@sveltejs/kit";

import { requireAdmin } from "#lib/server/admin.server.ts";
import { loadSectionCourseRows } from "@/routes/admin/section-courses/section-courses.server.js";

import type { RequestHandler } from "./$types";

export const GET: RequestHandler = async ({ request, url }) => {
  const { actor } = await requireAdmin(request.headers);

  if (actor.assignmentId !== url.searchParams.get("assignment")) {
    error(403, "The active role changed. Reopen Section courses.");
  }

  return Response.json(await loadSectionCourseRows(request, url), {
    headers: { "cache-control": "private, no-store" },
  });
};
