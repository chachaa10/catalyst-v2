import { fail } from "@sveltejs/kit";

import {
  readDataRequestsPage,
  submitDataRequestFromForm,
} from "#lib/server/student/account/data-requests.server.ts";
import { requireStudent } from "#lib/server/student/session.server.ts";

import type { Actions, PageServerLoad } from "./$types";

export const load = (async ({ locals }) => {
  const actor = await requireStudent(locals);
  const dataRequests = await readDataRequestsPage({ actor });

  return { dataRequests };
}) satisfies PageServerLoad;

export const actions = {
  submit: async ({ locals, request }) => {
    const actor = await requireStudent(locals);

    const outcome = await submitDataRequestFromForm({
      actor,
      formData: await request.formData(),
      intent: "submit",
    });

    if (!outcome.ok) {
      return fail(outcome.status, outcome.failure);
    }

    return outcome.value;
  },
} satisfies Actions;
