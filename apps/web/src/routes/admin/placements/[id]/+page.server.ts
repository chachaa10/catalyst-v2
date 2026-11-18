import { recordSensitiveRead } from "@catalyst-v2/core/audit";
import {
  endPlacement,
  getPlacement,
  listAdvisers,
  movePlacement,
  overrideCompletion,
  reopenEvaluation,
} from "@catalyst-v2/core/placements";
import { error, fail } from "@sveltejs/kit";
import { superValidate } from "sveltekit-superforms";
import { zod4 } from "sveltekit-superforms/adapters";

import { feedback, fill } from "../../../../lib/feedback/register";
import { loadAdminActor } from "../../../../lib/server/admin-actor";
import {
  appErrorMessage,
  appErrorStatus,
} from "../../../../lib/server/admin.server";
import { runServerEffect } from "../../../../lib/server/effect-result.server";
import { loadCan, requirePermission } from "../../../../lib/server/permission";
import { runtime } from "../../../../lib/server/runtime.server";
import type { Actions, PageServerLoad } from "./$types";
import {
  endPlacementSchema,
  movePlacementSchema,
  overrideCompletionSchema,
  reopenEvaluationSchema,
} from "./schema.js";

type NoticeTone = "error" | "success";

const notice = (text: string, tone: NoticeTone) => ({ text, tone });

export const load = (async ({ params, request }) => {
  const { actor } = await loadAdminActor(request.headers);
  await requirePermission({
    action: "read",
    actor,
    resource: "placement",
    targetId: params.id,
    targetType: "placement",
  });
  const placement = await runtime.runPromise(
    getPlacement({ actor, placementId: params.id })
  );
  const can = await loadCan(actor);
  const advisers = can("placement", "move")
    ? await runtime.runPromise(listAdvisers({ actor }))
    : [];
  const read = await runServerEffect(
    recordSensitiveRead({
      actor,
      read: "student_record",
      targetId: placement.profileId,
      targetType: "student",
    })
  );
  if (!read.ok) {
    error(appErrorStatus(read.error), appErrorMessage(read.error));
  }
  const [endForm, moveForm, overrideForm] = await Promise.all([
    superValidate(
      { effectiveDate: "", placementId: placement.id, reason: "" },
      zod4(endPlacementSchema)
    ),
    superValidate(
      { adviserId: "", placementId: placement.id, reason: "" },
      zod4(movePlacementSchema)
    ),
    superValidate(
      { placementId: placement.id, reason: "" },
      zod4(overrideCompletionSchema)
    ),
  ]);
  const reopenEntries = await Promise.all(
    placement.evaluations.map(async (evaluation) => [
      evaluation.id,
      await superValidate(
        { evaluationId: evaluation.id, reason: "" },
        zod4(reopenEvaluationSchema)
      ),
    ])
  );
  return {
    advisers,
    canEnd: can("placement", "end"),
    canMove: can("placement", "move"),
    canOverride: can("completion", "override"),
    canReopen: can("evaluation", "reopen"),
    endForm,
    moveForm,
    overrideForm,
    placement,
    reopenForms: Object.fromEntries(reopenEntries),
  };
}) satisfies PageServerLoad;

export const actions = {
  end: async ({ request }) => {
    const { actor } = await loadAdminActor(request.headers);
    const endForm = await superValidate(request, zod4(endPlacementSchema));
    if (!endForm.valid) {
      return fail(400, { endForm, notice: null });
    }
    const result = await runServerEffect(
      endPlacement({
        actor,
        effectiveDate: endForm.data.effectiveDate,
        placementId: endForm.data.placementId,
        reason: endForm.data.reason,
      })
    );
    if (!result.ok) {
      return fail(appErrorStatus(result.error), {
        endForm,
        notice: notice(
          fill(feedback.endPlacement.failure, {
            reason: appErrorMessage(result.error),
          }),
          "error"
        ),
      });
    }
    return {
      endForm,
      notice: notice(feedback.endPlacement.success, "success"),
    };
  },

  move: async ({ request }) => {
    const { actor } = await loadAdminActor(request.headers);
    const moveForm = await superValidate(request, zod4(movePlacementSchema));
    if (!moveForm.valid) {
      return fail(400, { moveForm, notice: null });
    }
    const result = await runServerEffect(
      movePlacement({
        actor,
        adviserId: moveForm.data.adviserId,
        placementId: moveForm.data.placementId,
        reason: moveForm.data.reason,
      })
    );
    if (!result.ok) {
      return fail(appErrorStatus(result.error), {
        moveForm,
        notice: notice(feedback.movePlacement.failure, "error"),
      });
    }
    return {
      moveForm,
      notice: notice(
        fill(feedback.movePlacement.success, {
          name: result.value.adviserName,
        }),
        "success"
      ),
    };
  },

  override: async ({ request }) => {
    const { actor } = await loadAdminActor(request.headers);
    const overrideForm = await superValidate(
      request,
      zod4(overrideCompletionSchema)
    );
    if (!overrideForm.valid) {
      return fail(400, { overrideForm, notice: null });
    }
    const result = await runServerEffect(
      overrideCompletion({
        actor,
        placementId: overrideForm.data.placementId,
        reason: overrideForm.data.reason,
      })
    );
    if (!result.ok) {
      return fail(appErrorStatus(result.error), {
        overrideForm,
        notice: notice(feedback.overrideCompletion.failure, "error"),
      });
    }
    return {
      overrideForm,
      notice: notice(feedback.overrideCompletion.success, "success"),
    };
  },

  reopen: async ({ request }) => {
    const { actor } = await loadAdminActor(request.headers);
    const reopenForm = await superValidate(
      request,
      zod4(reopenEvaluationSchema)
    );
    if (!reopenForm.valid) {
      return fail(400, { reopenForm, notice: null });
    }
    const result = await runServerEffect(
      reopenEvaluation({
        actor,
        evaluationId: reopenForm.data.evaluationId,
        reason: reopenForm.data.reason,
      })
    );
    if (!result.ok) {
      return fail(appErrorStatus(result.error), {
        reopenForm,
        notice: notice(feedback.reopenEvaluation.failure, "error"),
      });
    }
    return {
      reopenForm,
      notice: notice(feedback.reopenEvaluation.success, "success"),
    };
  },
} satisfies Actions;
