import { listPrograms, listTerms } from "@catalyst-v2/core/academics";
import {
  listReportSummaries,
  readOjtAggregate,
} from "@catalyst-v2/core/reporting";

import { readOf } from "#lib/server/admin-load.server.ts";
import { runServerEffect } from "#lib/server/effect-result.server.ts";
import { sanitizeReportFilter } from "#lib/server/ojt/admin-extract.server.ts";

import type { PageServerLoad } from "./$types";

export const load = (async ({ parent, url }) => {
  const { actor } = await parent();

  const [programsResult, termsResult] = await Promise.all([
    runServerEffect(listPrograms({ actor })),
    runServerEffect(listTerms({ actor, search: "", state: "all" })),
  ]);

  const programs = programsResult.ok ? programsResult.value : [];

  const terms = termsResult.ok ? termsResult.value : [];

  const filter = sanitizeReportFilter({
    program: url.searchParams.get("program"),
    programs,
    status: url.searchParams.get("status"),
    term: url.searchParams.get("term"),
    terms,
  });

  const [aggregateResult, summariesResult] = await Promise.all([
    runServerEffect(readOjtAggregate({ actor, filter })),
    runServerEffect(
      listReportSummaries({
        actor,
        filter: {
          programId: filter.programId,
          status: filter.status ?? null,
          termId: filter.termId,
        },
      })
    ),
  ]);

  return {
    aggregate: readOf(aggregateResult),
    program: filter.programId ?? "",
    programs: programs.map((row) => ({
      label: `${row.code} · ${row.name}`,
      value: row.id,
    })),
    status: filter.status ?? "",
    summaries: readOf(summariesResult),
    term: filter.termId ?? "",
    terms: terms.map((row) => ({
      label: `${row.code} · ${row.name}`,
      value: row.id,
    })),
  };
}) satisfies PageServerLoad;
