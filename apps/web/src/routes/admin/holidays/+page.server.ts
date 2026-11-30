import {
  addHoliday,
  addHolidaySchema,
  countSchoolDays,
  getActiveTerm,
  listHolidays,
  removeHoliday,
  removeHolidaySchema,
  schoolDayKey,
} from "@catalyst-v2/core/academics";
import type { HolidayRow, TermDetail } from "@catalyst-v2/core/academics";
import { error, fail } from "@sveltejs/kit";
import { Effect } from "effect";
import type { ErrorStatus } from "sveltekit-superforms";
import { message, superValidate } from "sveltekit-superforms";
import { zod4 } from "sveltekit-superforms/adapters";

import { feedback, fill } from "#lib/feedback/register.ts";
import {
  appErrorMessage,
  appErrorStatus,
  requireAdmin,
} from "#lib/server/admin.server.ts";
import { runServerEffect } from "#lib/server/effect-result.server.ts";
import { loadCan, requirePermission } from "#lib/server/permission.ts";

import type { Actions, PageServerLoad } from "./$types";
import type { HolidayUndo, HolidayUndoKind } from "./undo.js";

const addEntry = feedback.addHoliday;
const removeEntry = feedback.removeHoliday;

/** A date input and the day column both hold a UTC day, so the key is the value. */
const toCalendarDate = (value: string) => new Date(`${value}T00:00:00.000Z`);

const toUndo = (row: HolidayRow, kind: HolidayUndoKind): HolidayUndo => ({
  date: schoolDayKey(row.date),
  id: row.id,
  kind,
  name: row.name,
  termId: row.termId,
});

const field = (form: FormData, name: string) => String(form.get(name) ?? "");

export const load = (async ({ request }) => {
  const { actor } = await requireAdmin(request.headers);
  await requirePermission({
    action: "read",
    actor,
    resource: "term",
    targetType: "term",
  });

  const can = await loadCan(actor);
  const termResult = await runServerEffect(getActiveTerm({ actor }));

  if (!termResult.ok) {
    error(appErrorStatus(termResult.error), appErrorMessage(termResult.error));
  }

  const term: TermDetail | null = termResult.value;

  const addForm = await superValidate(
    { date: "", name: "", termId: term?.id ?? "" },
    zod4(addHolidaySchema),
    { errors: false }
  );

  if (!term) {
    return {
      addForm,
      canUpdate: can("term", "update"),
      holidays: [] as HolidayRow[],
      maxDate: "",
      minDate: "",
      schoolDays: 0,
      term: null,
    };
  }

  const calendarResult = await runServerEffect(
    Effect.all(
      {
        holidays: listHolidays({ actor, termId: term.id }),
        schoolDays: countSchoolDays({
          actor,
          from: term.startsAt,
          to: term.endsAt,
        }),
      },
      { concurrency: "unbounded" }
    )
  );

  if (!calendarResult.ok) {
    error(
      appErrorStatus(calendarResult.error),
      appErrorMessage(calendarResult.error)
    );
  }

  return {
    addForm,
    canUpdate: can("term", "update"),
    holidays: calendarResult.value.holidays as HolidayRow[],
    maxDate: schoolDayKey(term.endsAt),
    minDate: schoolDayKey(term.startsAt),
    schoolDays: calendarResult.value.schoolDays,
    term,
  };
}) satisfies PageServerLoad;

/** Remove one date. The remove and the undo of an add share this handler. */
const removeHolidayById = async (request: Request) => {
  const { actor } = await requireAdmin(request.headers);
  const form = await request.formData();
  const parsed = removeHolidaySchema.safeParse({ id: field(form, "id") });

  await requirePermission({
    action: "update",
    actor,
    resource: "term",
    targetId: parsed.success ? parsed.data.id : null,
    targetType: "holiday",
  });

  if (!parsed.success) {
    const text = fill(removeEntry.failure, {
      reason: parsed.error.issues[0]?.message ?? "Check the row.",
    });
    return fail(400, { error: text, undo: null });
  }

  const result = await runServerEffect(
    removeHoliday({ actor, id: parsed.data.id })
  );

  if (!result.ok) {
    const text = fill(removeEntry.failure, {
      reason: appErrorMessage(result.error),
    });
    return fail(appErrorStatus(result.error), { error: text, undo: null });
  }

  return { error: null, undo: toUndo(result.value, "removed") };
};

/** Put a removed date back. The undo of a remove reads the values of the row. */
const restoreHoliday = async (request: Request) => {
  const { actor } = await requireAdmin(request.headers);
  const form = await request.formData();
  const parsed = addHolidaySchema.safeParse({
    date: field(form, "date"),
    name: field(form, "name"),
    termId: field(form, "termId"),
  });

  await requirePermission({
    action: "update",
    actor,
    resource: "term",
    targetId: parsed.success ? parsed.data.termId : null,
    targetType: "term",
  });

  if (!parsed.success) {
    return fail(400, { error: addEntry.failure, undo: null });
  }

  const result = await runServerEffect(
    addHoliday({
      actor,
      date: toCalendarDate(parsed.data.date),
      name: parsed.data.name,
      termId: parsed.data.termId,
    })
  );

  if (!result.ok) {
    return fail(appErrorStatus(result.error), {
      error: addEntry.failure,
      undo: null,
    });
  }

  return { error: null, undo: toUndo(result.value, "added") };
};

export const actions = {
  add: async ({ request }) => {
    const { actor } = await requireAdmin(request.headers);
    const form = await superValidate(request, zod4(addHolidaySchema));

    await requirePermission({
      action: "update",
      actor,
      resource: "term",
      targetId: form.data.termId,
      targetType: "term",
    });

    if (!form.valid) {
      return fail(400, { error: null, form, undo: null });
    }

    const result = await runServerEffect(
      addHoliday({
        actor,
        date: toCalendarDate(form.data.date),
        name: form.data.name,
        termId: form.data.termId,
      })
    );

    if (!result.ok) {
      return message(form, addEntry.failure, {
        status: appErrorStatus(result.error) as ErrorStatus,
      });
    }

    return { error: null, form, undo: toUndo(result.value, "added") };
  },
  remove: ({ request }) => removeHolidayById(request),
  undoAdd: ({ request }) => removeHolidayById(request),
  undoRemove: ({ request }) => restoreHoliday(request),
} satisfies Actions;
