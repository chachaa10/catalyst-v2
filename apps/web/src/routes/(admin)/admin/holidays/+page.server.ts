import {
  addHoliday,
  addHolidaySchema,
  listHolidays,
  listTerms,
  removeHoliday,
  removeHolidaySchema,
} from "@catalyst-v2/core/academics";
import type { HolidayRow, TermRow } from "@catalyst-v2/core/academics";
import { redirect } from "@sveltejs/kit";
import { Schema } from "effect";

import type { ReadResult } from "#lib/server/admin-load.server.ts";
import {
  failWith,
  formRecord,
  paramOf,
  readOf,
  textOf,
} from "#lib/server/admin-load.server.ts";
import { requireAdmin } from "#lib/server/admin.server.ts";
import { runServerEffect } from "#lib/server/effect-result.server.ts";
import { setFlash } from "#lib/server/flash.server.ts";

import type { Actions, PageServerLoad } from "./$types";

interface HolidayFact {
  date: string;
  dateOnly: string;
  id: string;
  name: string;
  termCode: string;
  termId: string;
}

const holidayFactOf = (holiday: HolidayRow) => {
  const fact: HolidayFact = {
    date: holiday.date.toISOString(),
    dateOnly: holiday.date.toISOString().slice(0, 10),
    id: holiday.id,
    name: holiday.name,
    termCode: holiday.termCode,
    termId: holiday.termId,
  };

  return fact;
};

const termOptionsOf = (terms: readonly TermRow[]) =>
  terms.map((term) => ({
    label: `${term.name} (${term.code})`,
    value: term.id,
  }));

export const load = (async ({ parent, url }) => {
  const { actor } = await parent();

  const search = paramOf(url, "search");
  const requestedTermId = paramOf(url, "term");

  const termsResult = await runServerEffect(
    listTerms({ actor, search: "", state: "" })
  );

  const termOptions = termsResult.ok ? termOptionsOf(termsResult.value) : [];

  const fallbackTermId = termOptions[0]?.value ?? "";

  const termId = termOptions.some((option) => option.value === requestedTermId)
    ? requestedTermId
    : fallbackTermId;

  const holidaysResult =
    termId === ""
      ? null
      : await runServerEffect(listHolidays({ actor, termId }));

  let holidays: ReadResult<HolidayFact[]>;

  if (holidaysResult === null) {
    holidays = { ok: true, value: [] };
  } else if (holidaysResult.ok) {
    const query = search.trim().toLowerCase();

    holidays = {
      ok: true,
      value: holidaysResult.value
        .map(holidayFactOf)
        .filter(
          (holiday) =>
            query === "" || holiday.name.toLowerCase().includes(query)
        ),
    };
  } else {
    holidays = readOf(holidaysResult);
  }

  return {
    holidays,
    search,
    termId,
    termOptions,
    terms: readOf(termsResult),
  };
}) satisfies PageServerLoad;

export const actions = {
  add: async ({ cookies, request }) => {
    const { actor } = await requireAdmin(request.headers);
    const formData = await request.formData();

    const decoded = await runServerEffect(
      Schema.decodeUnknownEffect(addHolidaySchema)(formRecord(formData))
    );

    if (!decoded.ok) {
      return failWith(decoded.error);
    }

    const result = await runServerEffect(
      addHoliday({
        actor,
        date: new Date(`${decoded.value.date}T00:00:00`),
        name: decoded.value.name,
        termId: decoded.value.termId,
      })
    );

    if (!result.ok) {
      return failWith(result.error);
    }

    setFlash(cookies, "Holiday added.");

    return redirect(307, `/admin/holidays?term=${decoded.value.termId}`);
  },
  remove: async ({ cookies, request }) => {
    const { actor } = await requireAdmin(request.headers);
    const formData = await request.formData();

    const termId = textOf(formData, "termId");

    const decoded = await runServerEffect(
      Schema.decodeEffect(removeHolidaySchema)({ id: textOf(formData, "id") })
    );

    if (!decoded.ok) {
      return failWith(decoded.error);
    }

    const result = await runServerEffect(
      removeHoliday({ actor, id: decoded.value.id })
    );

    if (!result.ok) {
      return failWith(result.error);
    }

    setFlash(cookies, "Holiday removed.");

    return redirect(
      307,
      termId === "" ? "/admin/holidays" : `/admin/holidays?term=${termId}`
    );
  },
} satisfies Actions;
