import {
  permissionActions,
  permissionResources,
  roles,
  savePermissionGroup,
} from "@catalyst-v2/core/identity";
import type { Actor, PermissionGrantRow } from "@catalyst-v2/core/identity";
import {
  bulkReassignAdvisersSchema,
  listCourses,
  listPrograms,
  listSectionCourses,
  listTerms,
  reassignAdviserSchema,
  reassignAdvisers,
  updateCourseHours,
} from "@catalyst-v2/core/academics";
import {
  exportOjtAggregate,
  placementStatuses,
} from "@catalyst-v2/core/reporting";
import type { OjtAggregateFilter } from "@catalyst-v2/core/reporting";
import { createStudentAccounts } from "@catalyst-v2/core/students";
import { z } from "zod";

import { feedback } from "#lib/feedback/register.ts";

import { appErrorMessage, appErrorStatus } from "../admin.server.js";
import { runServerEffect } from "../effect-result.server.js";

/**
 * Logic re-extracted from deleted route server files (UI removal audit).
 * Sources:
 *  - admin/reports/export/+server.ts (CSV escaping + filter sanitisation)
 *  - admin/permissions/+page.server.ts (cell-outside-group + row expansion)
 *  - admin/students/+page.server.ts (createAccounts orchestration)
 *  - admin/courses/+page.server.ts (unchanged hours guard)
 *  - admin/section-courses/+page.server.ts and [id]/+page.server.ts
 *    (already-assigned guards)
 * Core academics/students/reporting already contain the underlying
 * operations; the items below are the route-level validation/guards and
 * the CSV serialisation that core does not do (core returns raw cells).
 */

// Re-exported so callers do not need a second import for these helpers.
export { feedback };

const isOneOf = <T extends string>(
  values: readonly T[],
  value: string | undefined
): value is T => value !== undefined && values.some((item) => item === value);

// --- Reports export --------------------------------------------------------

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
}): OjtAggregateFilter => {
  const program = input.programs.some((row) => row.id === input.program)
    ? input.program
    : null;
  const term = input.terms.some((row) => row.id === input.term)
    ? input.term
    : null;
  const status = placementStatuses.find((value) => value === (input.status ?? ""));
  return status === undefined
    ? { programId: program, termId: term }
    : { programId: program, status, termId: term };
};

export const exportOjtAggregateCsv = async (
  actor: Actor,
  raw: { program: string | null; status: string | null; term: string | null }
): Promise<
  | { body: string; filename: string; ok: true }
  | { message: string; ok: false; status: number }
> => {
  const [programs, terms] = await Promise.all([
    runServerEffect(listPrograms({ actor })),
    runServerEffect(listTerms({ actor, search: "", state: "all" })),
  ]);
  if (!programs.ok) {
    return {
      message: appErrorMessage(programs.error),
      ok: false,
      status: appErrorStatus(programs.error),
    };
  }
  if (!terms.ok) {
    return {
      message: appErrorMessage(terms.error),
      ok: false,
      status: appErrorStatus(terms.error),
    };
  }

  const filter = sanitizeReportFilter({
    program: raw.program,
    programs: programs.value,
    status: raw.status,
    term: raw.term,
    terms: terms.value,
  });

  const result = await runServerEffect(
    exportOjtAggregate({ actor, filter })
  );
  if (!result.ok) {
    return {
      message: appErrorMessage(result.error),
      ok: false,
      status: appErrorStatus(result.error),
    };
  }

  return {
    body: buildOjtAggregateCsvBody(result.value.header, result.value.rows),
    filename: result.value.filename,
    ok: true,
  };
};

// --- Permissions -----------------------------------------------------------

export type BuildPermissionRowsResult =
  | { ok: true; rows: PermissionGrantRow[] }
  | { message: string; ok: false };

/**
 * permissions save: reject any submitted cell outside the selected group,
 * then expand every group key into a grant row (allowed iff submitted).
 */
export const buildPermissionRows = (
  groupKeys: readonly string[],
  cells: readonly string[]
): BuildPermissionRowsResult => {
  const keys = new Set(groupKeys);
  if (cells.some((key) => !keys.has(key))) {
    return { message: "A submitted cell sits outside the selected group.", ok: false };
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
  return { ok: true, rows };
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

// --- Student accounts ------------------------------------------------------

const accountBatchSchema = z.object({
  created: z.array(
    z.object({
      email: z.string(),
      name: z.string(),
      password: z.string(),
      studentId: z.string(),
    })
  ),
  skipped: z.array(z.object({ reason: z.string() })),
});

export type StudentAccountMailer = (input: {
  email: string;
  name: string;
  password: string;
  studentId: string;
}) => Promise<boolean>;

/**
 * students createAccounts: empty selection is a no-op; each created
 * account is mailed (existing routes/admin/students/mail.server.ts
 * sendStudentAccountEmail stays in place and can be passed in).
 */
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

  const parsed = accountBatchSchema.safeParse(result.value);
  if (!parsed.success) {
    return {
      error: new Error("Accounts could not be created. Try again."),
      ok: false as const,
      unchanged: false,
    };
  }

  const created = await Promise.all(
    parsed.data.created.map(async (row) => ({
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
      skipped: parsed.data.skipped.length,
      total: created.length + parsed.data.skipped.length,
      withoutEmail: parsed.data.skipped.filter((row) =>
        row.reason.includes("email")
      ).length,
    },
    ok: true as const,
    unchanged: false,
  };
};

// --- Courses / section-courses unchanged guards ----------------------------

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
  values: z.infer<typeof bulkReassignAdvisersSchema>
) => {
  const parsed = bulkReassignAdvisersSchema.safeParse(values);
  if (!parsed.success) {
    return { ok: false as const, error: parsed.error };
  }

  // Route quirk preserved: the unchanged shortcut only ran when the
  // reason was empty (the schema normally requires a reason, so this
  // branch guarded the empty-reason resubmission path).
  if (parsed.data.reason.trim() === "") {
    const current = await runServerEffect(
      listSectionCourses({ actor, search: "" })
    );
    if (current.ok) {
      const selected = new Set(parsed.data.ids);
      const unchanged = current.value
        .filter((row) => selected.has(row.id))
        .every((row) => row.adviserId === parsed.data.adviserId);
      if (unchanged && current.value.some((row) => selected.has(row.id))) {
        return { changed: false, ok: true as const };
      }
    }
  }

  const result = await runServerEffect(reassignAdvisers({ ...parsed.data, actor }));
  return result.ok
    ? { changed: true, ok: true as const, value: result.value }
    : { changed: false, error: result.error, ok: false as const };
};

export { reassignAdviserSchema };
