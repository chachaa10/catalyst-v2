import { listPrograms, listTerms } from "@catalyst-v2/core/academics";
import {
  placementStatuses,
  readOjtAggregate,
} from "@catalyst-v2/core/reporting";
import { error } from "@sveltejs/kit";

import {
  appErrorMessage,
  appErrorStatus,
  requireAdmin,
} from "#lib/server/admin.server.js";
import { runServerEffect } from "#lib/server/effect-result.server.js";

import type { PageServerLoad } from "./$types";

/**
 * ADM-WF-004. The Admin reads totals by program, term, and OJT status.
 * The report holds no student row, no progress detail, and no file link.
 */
export const load = (async ({ request, url }) => {
  const { actor, user } = await requireAdmin(request.headers);

  const rawProgram = (url.searchParams.get("program") ?? "").trim();
  const rawTerm = (url.searchParams.get("term") ?? "").trim();
  const rawStatus = (url.searchParams.get("status") ?? "").trim();
  const status = placementStatuses.find((value) => value === rawStatus) ?? null;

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

  const programOptions = programs.value.map((row) => ({
    label: `${row.code.toUpperCase()} · ${row.name}`,
    value: row.id,
  }));
  const termOptions = terms.value.map((row) => ({
    label: `${row.code.toUpperCase()} · ${row.name}`,
    value: row.id,
  }));

  // A stale filter value is dropped before the read, so the screen and the CSV
  // answer the same rows.
  const program = programOptions.some((option) => option.value === rawProgram)
    ? rawProgram
    : "";
  const term = termOptions.some((option) => option.value === rawTerm)
    ? rawTerm
    : "";

  const aggregate = await runServerEffect(
    readOjtAggregate({
      actor,
      filter: {
        programId: program.length > 0 ? program : null,
        status,
        termId: term.length > 0 ? term : null,
      },
    })
  );
  if (!aggregate.ok) {
    error(appErrorStatus(aggregate.error), appErrorMessage(aggregate.error));
  }

  return {
    aggregate: aggregate.value,
    program,
    programOptions,
    status: status ?? "",
    statusOptions: placementStatuses.map((value) => ({
      label: value.charAt(0).toUpperCase() + value.slice(1),
      value,
    })),
    term,
    termOptions,
    user,
  };
}) satisfies PageServerLoad;
