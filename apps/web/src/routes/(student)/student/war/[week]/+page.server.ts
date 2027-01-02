import { fail } from "@sveltejs/kit";

import { requireStudent } from "#lib/server/student/session.server.ts";
import {
  readWarDetail,
  saveWarDraftFromForm,
  submitWarFromForm,
} from "#lib/server/student/work/war.server.ts";

import type { Actions, PageServerLoad } from "./$types";

export const load = (async ({ parent, params, url }) => {
  const { actor } = await parent();
  const copyJournal = url.searchParams.get("copyJournal");
  const { week } = params;

  const resolveDeferred = async () => ({
    war: await readWarDetail({ actor, copyJournal, week }),
    week,
  });

  const deferred = resolveDeferred();

  return { deferred };
}) satisfies PageServerLoad;

export const actions = {
  save: async ({ locals, request }) => {
    const actor = await requireStudent(locals);
    const formData = await request.formData();
    const outcome = await saveWarDraftFromForm({ actor, formData });

    if (!outcome.ok) {
      return fail(outcome.status, outcome.failure);
    }

    return { saved: outcome.value };
  },
  submit: async ({ locals, request }) => {
    const actor = await requireStudent(locals);
    const formData = await request.formData();
    const outcome = await submitWarFromForm({ actor, formData });

    if (!outcome.ok) {
      return fail(outcome.status, outcome.failure);
    }

    return { submitted: outcome.value };
  },
} satisfies Actions;
