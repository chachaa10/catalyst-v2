import { error } from "@sveltejs/kit";

import { csvResponse } from "#lib/server/admin-load.server.ts";
import { requireAdmin } from "#lib/server/admin.server.ts";
import { exportOjtAggregateCsv } from "#lib/server/ojt/admin-extract.server.ts";

import type { RequestHandler } from "./$types";

export const GET: RequestHandler = async ({ request, url }) => {
  const { actor } = await requireAdmin(request.headers);

  const result = await exportOjtAggregateCsv(actor, {
    program: url.searchParams.get("program"),
    status: url.searchParams.get("status"),
    term: url.searchParams.get("term"),
  });

  if (!result.ok) {
    error(result.status, result.message);
  }

  return csvResponse(result.body, result.filename);
};
