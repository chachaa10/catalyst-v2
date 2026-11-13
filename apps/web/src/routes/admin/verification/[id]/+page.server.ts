import { getCase, reopenCase } from "@catalyst-v2/core/verification";
import { fail, message, superValidate } from "sveltekit-superforms";
import type { ErrorStatus } from "sveltekit-superforms";
import { zod4 } from "sveltekit-superforms/adapters";

import { toActionFailure } from "../../../../lib/server/action";
import { loadAdminActor } from "../../../../lib/server/admin-actor";
import { runServerEffect } from "../../../../lib/server/effect-result.server";
import type { Actions, PageServerLoad } from "./$types";
import { reopenCaseSchema } from "./schema.js";

export const load = (async ({ params, request }) => {
  const { actor } = await loadAdminActor(request.headers);
  const result = await runServerEffect(getCase({ actor, caseId: params.id }));
  if (!result.ok) {
    throw result.error;
  }
  return {
    caseRow: result.value,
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
    const result = await runServerEffect(
      reopenCase({ actor, caseId: params.id, reason: reopenForm.data.reason })
    );
    if (!result.ok) {
      const failure = toActionFailure(result.error);
      return message(reopenForm, String(failure.data.message), {
        status: failure.status as ErrorStatus,
      });
    }
    return { reopenForm, success: true };
  },
} satisfies Actions;
