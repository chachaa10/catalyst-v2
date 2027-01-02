import { fail, redirect } from "@sveltejs/kit";

import { setStudentFlash } from "#lib/server/flash.server.ts";
import { requireStudent } from "#lib/server/student/session.server.ts";
import {
  deleteJournalFromForm,
  readJournalPage,
  saveJournalFromForm,
} from "#lib/server/student/work/journal.server.ts";

import type { Actions, PageServerLoad } from "./$types";

export const load = (async ({ parent, url }) => {
  const { actor } = await parent();
  const search = url.searchParams.get("q");
  const date = url.searchParams.get("date");

  const deferred = (async () => {
    const journal = await readJournalPage({ actor, date, search });

    return { journal, query: (search ?? "").trim() };
  })();

  return { deferred };
}) satisfies PageServerLoad;

export const actions = {
  delete: async ({ cookies, locals, request }) => {
    const actor = await requireStudent(locals);
    const formData = await request.formData();
    const outcome = await deleteJournalFromForm({ actor, formData });

    if (!outcome.ok) {
      return fail(outcome.status, outcome.failure);
    }

    setStudentFlash(
      cookies,
      `Journal entry for ${outcome.value.dateLabel} deleted. It is no longer in your journal.`,
      { title: "Journal entry deleted", tone: "success" }
    );

    return redirect(303, outcome.value.redirectTo);
  },
  save: async ({ locals, request }) => {
    const actor = await requireStudent(locals);
    const formData = await request.formData();
    const outcome = await saveJournalFromForm({ actor, formData });

    if (!outcome.ok) {
      return fail(outcome.status, outcome.failure);
    }

    return { saved: outcome.value };
  },
} satisfies Actions;
