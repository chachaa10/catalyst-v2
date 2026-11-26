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

  const [programs, terms, aggregate] = await Promise.all([
    runServerEffect(listPrograms({ actor })),
    runServerEffect(listTerms({ actor, search: "", state: "all" })),
    runServerEffect(
      readOjtAggregate({
        actor,
        filter: {
          programId: rawProgram.length > 0 ? rawProgram : null,
          status,
          termId: rawTerm.length > 0 ? rawTerm : null,
        },
      })
    ),
  ]);

  if (!programs.ok) {
    error(appErrorStatus(programs.error), appErrorMessage(programs.error));
  }
  if (!terms.ok) {
    error(appErrorStatus(terms.error), appErrorMessage(terms.error));
  }
  if (!aggregate.ok) {
    error(appErrorStatus(aggregate.error), appErrorMessage(aggregate.error));
  }

  const programOptions = programs.value.map((row) => ({
    label: `${row.code.toUpperCase()} · ${row.name}`,
    value: row.id,
  }));
  const termOptions = terms.value.map((row) => ({
    label: `${row.code.toUpperCase()} · ${row.name}`,
    value: row.id,
  }));

  // A stale filter value is dropped, so the screen and the CSV match.
  const program = programOptions.some((option) => option.value === rawProgram)
    ? rawProgram
    : "";
  const term = termOptions.some((option) => option.value === rawTerm)
    ? rawTerm
    : "";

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
