import { getCase, reopenCase } from "@catalyst-v2/core/verification";
import { fail, message, superValidate } from "sveltekit-superforms";
import type { ErrorStatus } from "sveltekit-superforms";
import { zod4 } from "sveltekit-superforms/adapters";

import { toActionFailure } from "../../../../lib/server/action";
import { loadAdminActor } from "../../../../lib/server/admin-actor";
import { runtime } from "../../../../lib/server/runtime.server";
import type { Actions, PageServerLoad } from "./$types";
import { reopenCaseSchema } from "./schema.js";

export const load = (async ({ params, request }) => {
  const { actor } = await loadAdminActor(request.headers);
  const caseRow = await runtime.runPromise(
    getCase({ actor, caseId: params.id })
  );
  return {
    caseRow,
    reopenForm: await superValidate({ reason: "" }, zod4(reopenCaseSchema)),
  };
}) satisfies PageServerLoad;

export const actions = {
  reopen: async ({ params, request }) => {
    const { actor } = await loadAdminActor(request.headers);
    const reopenForm = await superValidate(request, zod4(reopenCaseSchema));
    if (!reopenForm.valid) {
      return fail(400, { reopenForm });
    }
    try {
      await runtime.runPromise(
        reopenCase({ actor, caseId: params.id, reason: reopenForm.data.reason })
      );
      return { reopenForm, success: true };
    } catch (error) {
      const failure = toActionFailure(error);
      return message(reopenForm, String(failure.data.message), {
        status: failure.status as ErrorStatus,
      });
    }
  },
} satisfies Actions;
