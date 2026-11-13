import {
  endPlacement,
  getPlacement,
  overrideCompletion,
  reopenEvaluation,
} from "@catalyst-v2/core/placements";
import { fail, message, superValidate } from "sveltekit-superforms";
import type { ErrorStatus } from "sveltekit-superforms";
import { zod4 } from "sveltekit-superforms/adapters";

import { toActionFailure } from "../../../../lib/server/action";
import { loadAdminActor } from "../../../../lib/server/admin-actor";
import { runServerEffect } from "../../../../lib/server/effect-result.server";
import { runtime } from "../../../../lib/server/runtime.server";
import type { Actions, PageServerLoad } from "./$types";
import {
  endPlacementSchema,
  overrideCompletionSchema,
  reopenEvaluationSchema,
} from "./schema.js";

export const load = (async ({ params, request }) => {
  const { actor } = await loadAdminActor(request.headers);
  const placement = await runtime.runPromise(
    getPlacement({ actor, placementId: params.id })
  );
  const employerSubmitted = placement.evaluations.some(
    (evaluation: { evaluatorRole: string; status: string }) =>
      evaluation.evaluatorRole === "employer" &&
      evaluation.status === "submitted"
  );
  const remainingMinutes = Math.max(
    0,
    placement.totals.courseMinutes - placement.totals.approvedMinutes
  );
  const [endForm, overrideForm] = await Promise.all([
    superValidate({ reason: "" }, zod4(endPlacementSchema)),
    superValidate({ reason: "" }, zod4(overrideCompletionSchema)),
  ]);
  const reopenEntries = await Promise.all(
    placement.evaluations.map(async (evaluation: { id: string }) => [
      evaluation.id,
      await superValidate(
        { evaluationId: evaluation.id, reason: "" },
        zod4(reopenEvaluationSchema)
      ),
    ])
  );
  return {
    employerSubmitted,
    endForm,
    overrideForm,
    placement,
    remainingMinutes,
    reopenForms: Object.fromEntries(reopenEntries),
  };
}) satisfies PageServerLoad;

export const actions = {
  end: async ({ params, request }) => {
    const { actor } = await loadAdminActor(request.headers);
    const endForm = await superValidate(request, zod4(endPlacementSchema));
    if (!endForm.valid) {
      return fail(400, { endForm });
    }
    const result = await runServerEffect(
      endPlacement({
        actor,
        placementId: params.id,
        reason: endForm.data.reason,
      })
    );
    if (!result.ok) {
      const failure = toActionFailure(result.error);
      return message(endForm, String(failure.data.message), {
        status: failure.status as ErrorStatus,
      });
    }
    return { endForm, success: true };
  },
  override: async ({ params, request }) => {
    const { actor } = await loadAdminActor(request.headers);
    const overrideForm = await superValidate(
      request,
      zod4(overrideCompletionSchema)
    );
    if (!overrideForm.valid) {
      return fail(400, { overrideForm });
    }
    const result = await runServerEffect(
      overrideCompletion({
        actor,
        placementId: params.id,
        reason: overrideForm.data.reason,
      })
    );
    if (!result.ok) {
      const failure = toActionFailure(result.error);
      return message(overrideForm, String(failure.data.message), {
        status: failure.status as ErrorStatus,
      });
    }
    return { overrideForm, success: true };
  },
  reopenEval: async ({ request }) => {
    const { actor } = await loadAdminActor(request.headers);
    const reopenForm = await superValidate(
      request,
      zod4(reopenEvaluationSchema)
    );
    if (!reopenForm.valid) {
      return fail(400, { reopenForm });
    }
    const result = await runServerEffect(
      reopenEvaluation({
        actor,
        evaluationId: reopenForm.data.evaluationId,
        reason: reopenForm.data.reason,
      })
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
