import { fail, redirect } from "@sveltejs/kit";

import { setStudentFlash } from "#lib/server/flash.server.ts";
import { requireStudent } from "#lib/server/student/session.server.ts";
import {
  readTimePage,
  saveTimeFromForm,
  submitTimeFromForm,
  voidTimeFromForm,
} from "#lib/server/student/work/time.server.ts";

import type { Actions, PageServerLoad } from "./$types";

export const load = (async ({ parent, url }) => {
  const { actor } = await parent();
  const week = url.searchParams.get("week");
  const date = url.searchParams.get("date");

  const resolveDeferred = async () => ({
    time: await readTimePage({ actor, date, week }),
  });

  const deferred = resolveDeferred();

  return { deferred };
}) satisfies PageServerLoad;

export const actions = {
  save: async ({ locals, request }) => {
    const actor = await requireStudent(locals);
    const formData = await request.formData();
    const outcome = await saveTimeFromForm({ actor, formData });

    if (!outcome.ok) {
      return fail(outcome.status, outcome.failure);
    }

    return { saved: outcome.value };
  },
  submit: async ({ locals, request }) => {
    const actor = await requireStudent(locals);
    const formData = await request.formData();
    const outcome = await submitTimeFromForm({ actor, formData });

    if (!outcome.ok) {
      return fail(outcome.status, outcome.failure);
    }

    return { submitted: outcome.value };
  },
  void: async ({ cookies, locals, request }) => {
    const actor = await requireStudent(locals);
    const formData = await request.formData();
    const outcome = await voidTimeFromForm({ actor, formData });

    if (!outcome.ok) {
      return fail(outcome.status, outcome.failure);
    }

    setStudentFlash(
      cookies,
      `Time record for ${outcome.value.dateLabel} discarded. It is no longer in your weekly grid.`,
      { title: "Time record discarded", tone: "success" }
    );

    return redirect(303, outcome.value.redirectTo);
  },
} satisfies Actions;
