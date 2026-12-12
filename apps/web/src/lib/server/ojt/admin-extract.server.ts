import {
  bulkReassignAdvisersSchema,
  listCourses,
  listPrograms,
  listSectionCourses,
  listTerms,
  reassignAdvisers,
  updateCourseHours,
} from "@catalyst-v2/core/academics";
import {
  permissionActions,
  permissionResources,
  roles,
  savePermissionGroup,
} from "@catalyst-v2/core/identity";
import type { Actor, PermissionGrantRow } from "@catalyst-v2/core/identity";
import {
  exportOjtAggregate,
  placementStatuses,
} from "@catalyst-v2/core/reporting";
import type { OjtAggregateFilter } from "@catalyst-v2/core/reporting";
import { createStudentAccounts } from "@catalyst-v2/core/students";
import { Schema } from "effect";

import { feedback } from "#lib/feedback/register.ts";
import { appErrorMessage, appErrorStatus } from "@/lib/server/admin.server.js";
import { runServerEffect } from "@/lib/server/effect-result.server.js";

export { feedback } from "#lib/feedback/register.ts";

const isOneOf = <T extends string>(
  values: readonly T[],
  value: string | undefined
): value is T => value !== undefined && values.some((item) => item === value);

export const csvCell = (value: string) =>
  /[",\n]/u.test(value) ? `"${value.replaceAll('"', '""')}"` : value;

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

export const exportOjtAggregateCsv = async (
  actor: Actor,
  raw: { program: string | null; status: string | null; term: string | null }
) => {
  const [programs, terms] = await Promise.all([
    runServerEffect(listPrograms({ actor })),
    runServerEffect(listTerms({ actor, search: "", state: "all" })),
  ]);

  if (!programs.ok) {
    return {
      message: appErrorMessage(programs.error),
      ok: false,
      status: appErrorStatus(programs.error),
    } satisfies ExportOjtAggregateCsvResult;
  }

  if (!terms.ok) {
    return {
      message: appErrorMessage(terms.error),
      ok: false,
      status: appErrorStatus(terms.error),
    } satisfies ExportOjtAggregateCsvResult;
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
    return {
      message: appErrorMessage(result.error),
      ok: false,
      status: appErrorStatus(result.error),
    } satisfies ExportOjtAggregateCsvResult;
  }

  return {
    body: buildOjtAggregateCsvBody(result.value.header, result.value.rows),
    filename: result.value.filename,
    ok: true,
  } satisfies ExportOjtAggregateCsvResult;
};

export type BuildPermissionRowsResult =
  | { ok: true; rows: PermissionGrantRow[] }
  | { message: string; ok: false };

export const buildPermissionRows = (
  groupKeys: readonly string[],
  cells: readonly string[]
) => {
  const keys = new Set(groupKeys);

  if (cells.some((key) => !keys.has(key))) {
    return {
      message: "A submitted cell sits outside the selected group.",
      ok: false,
    } satisfies BuildPermissionRowsResult;
  }

  const allowed = new Set(cells);
  const rows: PermissionGrantRow[] = [];

  for (const key of keys) {
    const [role, resource, action] = key.split(":");

    if (
      isOneOf(roles, role) &&
      isOneOf(permissionResources, resource) &&
      isOneOf(permissionActions, action)
    ) {
      rows.push({ action, allowed: allowed.has(key), resource, role });
    }
  }

  return { ok: true, rows } satisfies BuildPermissionRowsResult;
};

export const savePermissionGroupRows = async (
  actor: Actor,
  rows: PermissionGrantRow[]
) => {
  const result = await runServerEffect(savePermissionGroup({ actor, rows }));

  if (result.ok) {
    return result;
  }

  const reason = appErrorMessage(result.error);

  return {
    ...result,
    message: reason.toLowerCase().includes("lock out")
      ? feedback.saveMatrix.failure
      : reason,
  };
};

const accountBatchSchema = Schema.Struct({
  created: Schema.Array(
    Schema.Struct({
      email: Schema.String,
      name: Schema.String,
      password: Schema.String,
      studentId: Schema.String,
    })
  ),
  skipped: Schema.Array(Schema.Struct({ reason: Schema.String })),
});

export type StudentAccountMailer = (input: {
  email: string;
  name: string;
  password: string;
  studentId: string;
}) => Promise<boolean>;

export const createStudentAccountsWithMail = async (
  actor: Actor,
  profileIds: readonly string[],
  mailer: StudentAccountMailer
) => {
  if (profileIds.length === 0) {
    return {
      batch: null,
      ok: true as const,
      unchanged: true,
    };
  }

  const result = await runServerEffect(
    createStudentAccounts({ actor, profileIds: [...profileIds] })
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

  const created = await Promise.all(
    parsed.value.created.map(async (row) => ({
      email: row.email,
      mailed: await mailer({
        email: row.email,
        name: row.name,
        password: row.password,
        studentId: row.studentId,
      }),
      studentId: row.studentId,
    }))
  );

  return {
    batch: {
      created: created.length,
      mailed: created.filter((row) => row.mailed).length,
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

  if ((parsed.value.reason ?? "").trim() === "") {
    const current = await runServerEffect(
      listSectionCourses({ actor, search: "" })
    );

    if (current.ok) {
      const selected = new Set(parsed.value.ids);

      const unchanged = current.value
        .filter((row) => selected.has(row.id))
        .every((row) => row.adviserId === parsed.value.adviserId);

      if (unchanged && current.value.some((row) => selected.has(row.id))) {
        return { changed: false, ok: true as const };
      }
    }
  }

  const result = await runServerEffect(
    reassignAdvisers({
      ...parsed.value,
      actor,
      reason: parsed.value.reason ?? "",
    })
  );

  return result.ok
    ? { changed: true, ok: true as const, value: result.value }
    : { changed: false, error: result.error, ok: false as const };
};

export { reassignAdviserSchema } from "@catalyst-v2/core/academics";
