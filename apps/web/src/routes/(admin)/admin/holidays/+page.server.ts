import {
  addHoliday,
  addHolidaySchema,
  removeHoliday,
  removeHolidaySchema,
  schoolDayKey,
} from "@catalyst-v2/core/academics";
import type { HolidayRow } from "@catalyst-v2/core/academics";
import { error, fail } from "@sveltejs/kit";
import { z } from "zod";

import { feedback, fill } from "#lib/feedback/register.ts";
import {
  appErrorMessage,
  appErrorStatus,
  requireAdmin,
} from "#lib/server/admin.server.ts";
import { runServerEffect } from "#lib/server/effect-result.server.ts";
import { loadCan, requirePermission } from "#lib/server/permission.ts";

import type { Actions, PageServerLoad } from "./$types";
import type { HolidayFailure, HolidayOutcome } from "./calendar.js";
import {
  loadActiveTerm,
  loadHolidayCalendar,
  requireHolidayReader,
} from "./calendar.server.js";
import type { HolidayUndoKind } from "./undo.js";

const activeTermSchema = z.object({
  archivedAt: z.coerce.date().nullable(),
  code: z.string(),
  courseCount: z.number(),
  createdAt: z.coerce.date(),
  endsAt: z.coerce.date(),
  id: z.string(),
  name: z.string(),
  sectionCount: z.number(),
  startsAt: z.coerce.date(),
  state: z.string(),
  studentCount: z.number(),
  updatedAt: z.coerce.date(),
});

const field = (form: FormData, name: string) => {
  const value = form.get(name);

  return value instanceof Blob ? "" : (value ?? "");
};

const outcome = (row: HolidayRow, kind: HolidayUndoKind, changed: boolean) =>
  ({
    outcome: {
      holiday: {
        date: schoolDayKey(row.date),
        id: row.id,
        kind,
        name: row.name,
        termId: row.termId,
      },
      status: changed ? "changed" : "unchanged",
    },
  }) satisfies { outcome: HolidayOutcome };

export const load = (async ({ request }) => {
  const actor = await requireHolidayReader(request);
  const can = loadCan(actor);

  const rawTerm: unknown = await loadActiveTerm(actor);
  const parsedTerm = activeTermSchema.safeParse(rawTerm);
  const term = parsedTerm.success ? parsedTerm.data : null;

  return {
    calendar: term ? await loadHolidayCalendar(actor, term) : null,
    canUpdate: can("term", "update"),
    scope: {
      assignmentId: actor.assignmentId,
      role: actor.role,
      userId: actor.userId,
    },
    term: term
      ? {
          code: term.code,
          id: term.id,
          maxDate: schoolDayKey(term.endsAt),
          minDate: schoolDayKey(term.startsAt),
          name: term.name,
        }
      : null,
  };
}) satisfies PageServerLoad;

const readWriteForm = async (request: Request) => {
  const { actor } = await requireAdmin(request.headers);
  const form = await request.formData();
  const assignment = form.get("assignment");

  if (assignment !== null && assignment !== actor.assignmentId) {
    error(403, "The active role changed. Reopen Holidays.");
  }

  return { actor, form };
};

const addHolidayFromForm = async (
  request: Request,
  preserveValues: boolean
) => {
  const { actor, form } = await readWriteForm(request);

  const values = {
    date: field(form, "date"),
    name: field(form, "name"),
    termId: field(form, "termId"),
  };

  await requirePermission({
    action: "update",
    actor,
    resource: "term",
    targetId: values.termId,
    targetType: "term",
  });
  const parsed = addHolidaySchema.safeParse(values);

  if (!parsed.success) {
    const failure: HolidayFailure = { error: feedback.addHoliday.failure };

    if (preserveValues) {
      failure.errors = z.flattenError(parsed.error).fieldErrors;
      failure.values = values;
    }

    return fail(400, failure);
  }

  const result = await runServerEffect(
    addHoliday({
      actor,
      date: new Date(`${parsed.data.date}T00:00:00.000Z`),
      name: parsed.data.name,
      termId: parsed.data.termId,
    })
  );

  if (!result.ok) {
    const failure: HolidayFailure = { error: feedback.addHoliday.failure };

    if (preserveValues) {
      failure.values = values;
    }

    return fail(appErrorStatus(result.error), failure);
  }

  return outcome(result.value.holiday, "added", result.value.changed);
};

const removeHolidayFromForm = async (request: Request) => {
  const { actor, form } = await readWriteForm(request);
  const parsed = removeHolidaySchema.safeParse({ id: field(form, "id") });
  await requirePermission({
    action: "update",
    actor,
    resource: "term",
    targetId: parsed.success ? parsed.data.id : null,
    targetType: "holiday",
  });

  if (!parsed.success) {
    return fail(400, {
      error: fill(feedback.removeHoliday.failure, {
        reason: "Select a holiday.",
      }),
    } satisfies HolidayFailure);
  }

  const result = await runServerEffect(
    removeHoliday({ actor, id: parsed.data.id })
  );

  if (!result.ok) {
    return fail(appErrorStatus(result.error), {
      error: fill(feedback.removeHoliday.failure, {
        reason: appErrorMessage(result.error),
      }),
    } satisfies HolidayFailure);
  }

  return outcome(result.value, "removed", true);
};

export const actions = {
  add: async ({ request }) => await addHolidayFromForm(request, true),
  remove: async ({ request }) => await removeHolidayFromForm(request),
  undoAdd: async ({ request }) => await removeHolidayFromForm(request),
  undoRemove: async ({ request }) => await addHolidayFromForm(request, false),
} satisfies Actions;
