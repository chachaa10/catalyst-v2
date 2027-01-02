import {
  bulkReassignAdvisersSchema,
  listCourses,
  listPrograms,
  listTerms,
  reassignAdvisers,
  updateCourseHours,
} from "@catalyst-v2/core/academics";
import type { Actor } from "@catalyst-v2/core/identity";
import {
  exportOjtAggregate,
  placementStatuses,
} from "@catalyst-v2/core/reporting";
import type { OjtAggregateFilter } from "@catalyst-v2/core/reporting";
import { createStudentAccounts } from "@catalyst-v2/core/students";
import { Schema } from "effect";

import { runServerEffect } from "@/lib/server/effect-result.server.js";
import { diagnose } from "@/lib/server/error-message.server.js";

export const csvCell = (value: string) => {
  const safe = /^[\t\r]|^\s*[=+@-]/u.test(value) ? `'${value}` : value;

  return /[",\r\n]/u.test(safe) ? `"${safe.replaceAll('"', '""')}"` : safe;
};

export const buildOjtAggregateCsvBody = (
  header: readonly string[],
  rows: readonly (readonly string[])[]
) =>
  [header, ...rows]
    .map((row) => row.map((value) => csvCell(value)).join(","))
    .join("\n");

export const sanitizeReportFilter = (input: {
  program: string | null;
  programs: readonly { id: string }[];
  status: string | null;
  term: string | null;
  terms: readonly { id: string }[];
}) => {
  const program = input.programs.some((row) => row.id === input.program)
    ? input.program
    : null;

  const term = input.terms.some((row) => row.id === input.term)
    ? input.term
    : null;

  const status = placementStatuses.find(
    (value) => value === (input.status ?? "")
  );

  return status === undefined
    ? ({ programId: program, termId: term } satisfies OjtAggregateFilter)
    : ({
        programId: program,
        status,
        termId: term,
      } satisfies OjtAggregateFilter);
};

type ExportOjtAggregateCsvResult =
  | { body: string; filename: string; ok: true }
  | { message: string; ok: false; status: number };

const exportFailureOf = (cause: unknown) => {
  const failure = diagnose(cause);

  const result: ExportOjtAggregateCsvResult = {
    message: failure.message,
    ok: false,
    status: failure.status ?? 500,
  };

  return result;
};

export const exportOjtAggregateCsv = async (
  actor: Actor,
  raw: { program: string | null; status: string | null; term: string | null }
) => {
  const [programs, terms] = await Promise.all([
    runServerEffect(listPrograms({ actor })),
    runServerEffect(listTerms({ actor, search: "", state: "all" })),
  ]);

  if (!programs.ok) {
    return exportFailureOf(programs.error);
  }

  if (!terms.ok) {
    return exportFailureOf(terms.error);
  }

  const filter = sanitizeReportFilter({
    program: raw.program,
    programs: programs.value,
    status: raw.status,
    term: raw.term,
    terms: terms.value,
  });

  const result = await runServerEffect(exportOjtAggregate({ actor, filter }));

  if (!result.ok) {
    return exportFailureOf(result.error);
  }

  return {
    body: buildOjtAggregateCsvBody(result.value.header, result.value.rows),
    filename: result.value.filename,
    ok: true,
  } satisfies ExportOjtAggregateCsvResult;
};

const accountBatchSchema = Schema.Struct({
  created: Schema.Array(
    Schema.Struct({
      email: Schema.String,
      name: Schema.String,
      studentId: Schema.String,
    })
  ),
  skipped: Schema.Array(Schema.Struct({ reason: Schema.String })),
});

export const createStudentAccountsWithMail = async (
  actor: Actor,
  profileIds: readonly string[],
  releaseAt?: Date
) => {
  if (profileIds.length === 0) {
    return {
      batch: null,
      ok: true as const,
      unchanged: true,
    };
  }

  const result = await runServerEffect(
    createStudentAccounts({ actor, profileIds: [...profileIds], releaseAt })
  );

  if (!result.ok) {
    return { error: result.error, ok: false as const, unchanged: false };
  }

  const parsed = await runServerEffect(
    Schema.decodeEffect(accountBatchSchema)(result.value)
  );

  if (!parsed.ok) {
    return {
      error: new Error("Accounts could not be created. Try again."),
      ok: false as const,
      unchanged: false,
    };
  }

  const created = parsed.value.created.map((row) => ({
    email: row.email,
    studentId: row.studentId,
  }));

  return {
    batch: {
      created: created.length,
      mailed: releaseAt === undefined ? created.length : 0,
      rows: created,
      skipped: parsed.value.skipped.length,
      total: created.length + parsed.value.skipped.length,
      withoutEmail: parsed.value.skipped.filter((row) =>
        row.reason.includes("email")
      ).length,
    },
    ok: true as const,
    unchanged: false,
  };
};

export const saveCourseHoursIfChanged = async (
  actor: Actor,
  input: { hours: number; id: string }
) => {
  const current = await runServerEffect(listCourses({ actor }));

  if (current.ok) {
    const row = current.value.find((course) => course.id === input.id);

    if (row?.defaultHours === input.hours) {
      return { changed: false, ok: true as const };
    }
  }

  const result = await runServerEffect(
    updateCourseHours({ actor, hours: input.hours, id: input.id })
  );

  return result.ok
    ? { changed: true, ok: true as const }
    : { changed: false, error: result.error, ok: false as const };
};

export const bulkReassignSectionCourseAdvisers = async (
  actor: Actor,
  values: Schema.Schema.Type<typeof bulkReassignAdvisersSchema>
) => {
  const parsed = await runServerEffect(
    Schema.decodeEffect(bulkReassignAdvisersSchema)(values)
  );

  if (!parsed.ok) {
    return { ok: false as const, error: parsed.error };
  }

  const result = await runServerEffect(
    reassignAdvisers({
      ...parsed.value,
      actor,
      reason: parsed.value.reason,
    })
  );

  return result.ok
    ? { changed: true, ok: true as const, value: result.value }
    : { changed: false, error: result.error, ok: false as const };
};

export { reassignAdviserSchema } from "@catalyst-v2/core/academics";
