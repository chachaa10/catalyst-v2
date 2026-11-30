import { listPrograms, listTerms } from "@catalyst-v2/core/academics";
import {
  placementStatuses,
  readOjtAggregate,
} from "@catalyst-v2/core/reporting";
import type { OjtAggregate } from "@catalyst-v2/core/reporting";
import { error } from "@sveltejs/kit";

import {
  appErrorMessage,
  appErrorStatus,
  requireAdmin,
} from "#lib/server/admin.server.js";
import { runServerEffect } from "#lib/server/effect-result.server.js";
import type { ServerEffectResult } from "#lib/server/effect-result.server.js";

import type { PageServerLoad } from "./$types";

interface FilterOption {
  label: string;
  value: string;
}

/** The filter that the totals and the CSV read, named in words. */
interface FilterSummary {
  program: string;
  status: string;
  term: string;
}

/** The read that did not answer. The screen shows this instead of a count. */
interface ReportFailure {
  message: string;
}

/** One read: a value, or the message that stands in place of the value. */
type Settled<T> = { message: string; ok: false } | { ok: true; value: T };

/**
 * A failed read shows a named failure instead of an empty report.
 * A denied read and a missing record keep their own status page.
 */
const settle = <T>(result: ServerEffectResult<T>): Settled<T> => {
  if (result.ok) {
    return { ok: true, value: result.value };
  }
  const message = appErrorMessage(result.error);
  const status = appErrorStatus(result.error);
  // A permission failure and a missing record are not a read failure.
  if (status < 500) {
    error(status, message);
  }
  return { message, ok: false };
};

/** The name of the chosen filter value, or the name of the open filter. */
const optionLabel = (
  options: readonly FilterOption[],
  value: string,
  fallback: string
) => options.find((option) => option.value === value)?.label ?? fallback;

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

  const statusOptions = placementStatuses.map((value) => ({
    label: value.charAt(0).toUpperCase() + value.slice(1),
    value,
  }));

  /**
   * The page frame for a read that did not answer. No count shows, so nobody
   * reads a zero as a real total. The filter bar stays, so the person can
   * change a filter and recover, and the applied values stay in the form.
   */
  const failed = (
    failure: ReportFailure,
    filter: { program: string; status: string; term: string },
    options: { program: FilterOption[]; term: FilterOption[] }
  ) => ({
    aggregate: null,
    failure,
    filterSummary: null,
    program: filter.program,
    programOptions: options.program,
    status: filter.status,
    statusOptions,
    term: filter.term,
    termOptions: options.term,
    user,
  });

  const [programsRead, termsRead] = await Promise.all([
    runServerEffect(listPrograms({ actor })),
    runServerEffect(listTerms({ actor, search: "", state: "all" })),
  ]);

  const programs = settle(programsRead);
  const terms = settle(termsRead);

  const programOptions = programs.ok
    ? programs.value.map((row) => ({
        label: `${row.code.toUpperCase()} · ${row.name}`,
        value: row.id,
      }))
    : [];
  const termOptions = terms.ok
    ? terms.value.map((row) => ({
        label: `${row.code.toUpperCase()} · ${row.name}`,
        value: row.id,
      }))
    : [];

  // A stale filter value is dropped before the read, so the screen, the CSV,
  // and the named filter answer the same rows.
  const program = programOptions.some((option) => option.value === rawProgram)
    ? rawProgram
    : "";
  const term = termOptions.some((option) => option.value === rawTerm)
    ? rawTerm
    : "";

  if (!programs.ok) {
    // The program list did not answer, so the chosen program keeps the value
    // that the person applied.
    return failed(
      { message: programs.message },
      { program: rawProgram, status: status ?? "", term },
      { program: programOptions, term: termOptions }
    );
  }
  if (!terms.ok) {
    return failed(
      { message: terms.message },
      { program, status: status ?? "", term: rawTerm },
      { program: programOptions, term: termOptions }
    );
  }

  const aggregateRead = await runServerEffect(
    readOjtAggregate({
      actor,
      filter: {
        programId: program.length > 0 ? program : null,
        status,
        termId: term.length > 0 ? term : null,
      },
    })
  );
  const aggregate = settle(aggregateRead);
  if (!aggregate.ok) {
    return failed(
      { message: aggregate.message },
      { program, status: status ?? "", term },
      { program: programOptions, term: termOptions }
    );
  }

  const filterSummary: FilterSummary = {
    program: optionLabel(programOptions, program, "All programs"),
    status: optionLabel(statusOptions, status ?? "", "All statuses"),
    term: optionLabel(termOptions, term, "All terms"),
  };

  return {
    aggregate: aggregate.value satisfies OjtAggregate,
    failure: null,
    filterSummary,
    program,
    programOptions,
    status: status ?? "",
    statusOptions,
    term,
    termOptions,
    user,
  };
}) satisfies PageServerLoad;
