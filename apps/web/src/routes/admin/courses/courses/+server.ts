import { error } from "@sveltejs/kit";

import { requireAdmin } from "#lib/server/admin.server.ts";
import {
  courseScope,
  loadCourses,
} from "@/routes/admin/courses/courses.server.js";

import type { RequestHandler } from "./$types";

export const GET: RequestHandler = async ({ request, url }) => {
  const assignment = courseScope(request, url.searchParams.get("assignment"));
  const { actor } = await requireAdmin(request.headers);

  if (actor.assignmentId !== assignment) {
    error(403, "The active role changed. Reopen Courses.");
  }

  return Response.json(await loadCourses(request), {
    headers: { "cache-control": "private, no-store" },
  });
};
