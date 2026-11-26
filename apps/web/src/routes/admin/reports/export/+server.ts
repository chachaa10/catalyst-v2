import {
  exportOjtAggregate,
  placementStatuses,
} from "@catalyst-v2/core/reporting";
import { error } from "@sveltejs/kit";

import {
  appErrorMessage,
  appErrorStatus,
  requireAdmin,
} from "#lib/server/admin.server.js";
import { runServerEffect } from "#lib/server/effect-result.server.js";

import type { RequestHandler } from "./$types";

const cell = (value: string): string =>
  /[",\n]/u.test(value) ? `"${value.replaceAll('"', '""')}"` : value;

/** The CSV holds the same totals that the screen shows for the same filter. */
export const GET: RequestHandler = async ({ request, url }) => {
  const { actor } = await requireAdmin(request.headers);

  const result = await runServerEffect(
    exportOjtAggregate({
      actor,
      filter: {
        programId: url.searchParams.get("program") || null,
        status: placementStatuses.find(
          (value) => value === (url.searchParams.get("status") ?? "")
        ),
        termId: url.searchParams.get("term") || null,
      },
    })
  );

  if (!result.ok) {
    error(appErrorStatus(result.error), appErrorMessage(result.error));
  }

  const { filename, header, rows } = result.value;
  const body = [header, ...rows]
    .map((row) => row.map((value) => cell(value)).join(","))
    .join("\n");

  return new Response(body, {
    headers: {
      "Cache-Control": "private, no-store",
      "Content-Disposition": `attachment; filename="${filename}"`,
      "Content-Type": "text/csv; charset=utf-8",
      "X-Content-Type-Options": "nosniff",
    },
  });
};
