import { decideMoa, getMoa } from "@catalyst-v2/core/organizations";
import { fail, message, superValidate } from "sveltekit-superforms";
import type { ErrorStatus } from "sveltekit-superforms";
import { zod4 } from "sveltekit-superforms/adapters";

import { toActionFailure } from "../../../../lib/server/action";
import { loadAdminActor } from "../../../../lib/server/admin-actor";
import { runServerEffect } from "../../../../lib/server/effect-result.server";
import { runtime } from "../../../../lib/server/runtime.server";
import type { Actions, PageServerLoad } from "./$types";
import { decideMoaSchema } from "./schema.js";

export const load = (async ({ params, request }) => {
  const { actor } = await loadAdminActor(request.headers);
  const moa = await runtime.runPromise(getMoa({ actor, moaId: params.id }));
  return {
    decideForm: await superValidate(
      { decision: "approve", reason: "" },
      zod4(decideMoaSchema)
    ),
    moa,
  };
}) satisfies PageServerLoad;

export const actions = {
  decide: async ({ params, request }) => {
    const { actor } = await loadAdminActor(request.headers);
    const decideForm = await superValidate(request, zod4(decideMoaSchema));
    if (!decideForm.valid) {
      return fail(400, { decideForm });
    }
    if (decideForm.data.decision === "reject" && !decideForm.data.reason) {
      return message(decideForm, "Enter a reason for rejection.", {
        status: 400,
      });
    }
    const result = await runServerEffect(
      decideMoa({
        actor,
        decision: decideForm.data.decision,
        moaId: params.id,
        reason: decideForm.data.reason,
      })
    );
    if (!result.ok) {
      const failure = toActionFailure(result.error);
      return message(decideForm, String(failure.data.message), {
        status: failure.status as ErrorStatus,
      });
    }
    return { decideForm, success: true };
  },
} satisfies Actions;
