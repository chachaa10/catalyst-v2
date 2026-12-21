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

interface FilterSummary {
  program: string;
  status: string;
  term: string;
}

interface ReportFailure {
  message: string;
}

interface ReportSettledFailure {
  readonly message: string;
  readonly ok: false;
}

interface ReportSettledSuccess<T> {
  readonly ok: true;
  readonly value: T;
}

const settle = <T>(result: ServerEffectResult<T>) => {
  if (result.ok) {
    return { ok: true, value: result.value } satisfies ReportSettledSuccess<T>;
  }

  const message = appErrorMessage(result.error);
  const status = appErrorStatus(result.error);

  if (status < 500) {
    error(status, message);
  }

  return { message, ok: false } satisfies ReportSettledFailure;
};

const optionLabel = (
  options: readonly FilterOption[],
  value: string,
  fallback: string
) => options.find((option) => option.value === value)?.label ?? fallback;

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

  const program = programOptions.some((option) => option.value === rawProgram)
    ? rawProgram
    : "";

  const term = termOptions.some((option) => option.value === rawTerm)
    ? rawTerm
    : "";

  if (!programs.ok) {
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
