import { fail } from "@sveltejs/kit";

import {
  readLibraryPage,
  uploadLibraryFromForm,
} from "#lib/server/student/account/documents.server.ts";
import { requireStudent } from "#lib/server/student/session.server.ts";

import type { Actions, PageServerLoad } from "./$types";

export const load = (async ({ parent }) => {
  const { actor } = await parent();

  const deferred = (async () => {
    const library = await readLibraryPage({ actor });

    return { library };
  })();

  return { deferred };
}) satisfies PageServerLoad;

export const actions = {
  uploadResume: async ({ locals, request }) => {
    const actor = await requireStudent(locals);
    const formData = await request.formData();

    const outcome = await uploadLibraryFromForm({
      actor,
      field: "resume",
      formData,
      intent: "resume",
      kind: "resume",
    });

    if (!outcome.ok) {
      return fail(outcome.status, outcome.failure);
    }

    return outcome.value;
  },
  uploadSupporting: async ({ locals, request }) => {
    const actor = await requireStudent(locals);
    const formData = await request.formData();

    const outcome = await uploadLibraryFromForm({
      actor,
      field: "supporting",
      formData,
      intent: "supporting",
      kind: "supporting",
    });

    if (!outcome.ok) {
      return fail(outcome.status, outcome.failure);
    }

    return outcome.value;
  },
} satisfies Actions;
