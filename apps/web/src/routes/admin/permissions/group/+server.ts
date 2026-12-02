import { error } from "@sveltejs/kit";

import { buildGroupView, defaultGroup, parseGroup } from "../groups.server.js";
import { loadMatrix, requireMatrixReader } from "../permissions.server.js";
import type { RequestHandler } from "./$types";

export const GET: RequestHandler = async ({ request, url }) => {
  const actor = await requireMatrixReader(request);
  if (actor.assignmentId !== url.searchParams.get("assignment")) {
    error(403, "The active role changed. Reopen the permission matrix.");
  }
  const raw = url.searchParams.get("view");
  const group = parseGroup(raw) ?? defaultGroup;
  if (raw && parseGroup(raw) === null) {
    error(400, "Choose a known role or resource group.");
  }
  const matrix = await loadMatrix(actor);
  return Response.json(buildGroupView(matrix, group), {
    headers: { "cache-control": "private, no-store" },
  });
};
