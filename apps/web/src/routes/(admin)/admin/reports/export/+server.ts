import { listPrograms, listTerms } from "@catalyst-v2/core/academics";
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

const cell = (value: string) =>
  /[",\n]/u.test(value) ? `"${value.replaceAll('"', '""')}"` : value;

export const GET: RequestHandler = async ({ request, url }) => {
  const { actor } = await requireAdmin(request.headers);

  const [programs, terms] = await Promise.all([
    runServerEffect(listPrograms({ actor })),
    runServerEffect(listTerms({ actor, search: "", state: "all" })),
  ]);

  if (!programs.ok) {
    error(appErrorStatus(programs.error), appErrorMessage(programs.error));
  }

  if (!terms.ok) {
    error(appErrorStatus(terms.error), appErrorMessage(terms.error));
  }

  const program = programs.value.some(
    (row) => row.id === url.searchParams.get("program")
  )
    ? url.searchParams.get("program")
    : null;

  const term = terms.value.some(
    (row) => row.id === url.searchParams.get("term")
  )
    ? url.searchParams.get("term")
    : null;

  const status = placementStatuses.find(
    (value) => value === (url.searchParams.get("status") ?? "")
  );

  const result = await runServerEffect(
    exportOjtAggregate({
      actor,
      filter:
        status === undefined
          ? { programId: program, termId: term }
          : { programId: program, status, termId: term },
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
