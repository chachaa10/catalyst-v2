import {
  endPlacement,
  getPlacement,
  overrideCompletion,
  reopenEvaluation,
} from "@catalyst-v2/core/placements";

import { toActionFailure } from "../../../../lib/server/action";
import { loadAdminActor } from "../../../../lib/server/admin-actor";
import { runtime } from "../../../../lib/server/runtime.server";
import type { Actions, PageServerLoad } from "./$types";

export const load = (async ({ params, request }) => {
  const { actor } = await loadAdminActor(request.headers);
  const placement = await runtime.runPromise(
    getPlacement({ actor, placementId: params.id })
  );
  return { placement };
}) satisfies PageServerLoad;

export const actions = {
  end: async ({ params, request }) => {
    const { actor } = await loadAdminActor(request.headers);
    const form = await request.formData();
    const reason = String(form.get("reason") ?? "");
    try {
      await runtime.runPromise(
        endPlacement({ actor, placementId: params.id, reason })
      );
      return { success: true };
    } catch (error) {
      return toActionFailure(error);
    }
  },
  override: async ({ params, request }) => {
    const { actor } = await loadAdminActor(request.headers);
    const form = await request.formData();
    const reason = String(form.get("reason") ?? "");
    try {
      await runtime.runPromise(
        overrideCompletion({
          actor,
          placementId: params.id,
          reason,
        })
      );
      return { success: true };
    } catch (error) {
      return toActionFailure(error);
    }
  },
  reopenEval: async ({ request }) => {
    const { actor } = await loadAdminActor(request.headers);
    const form = await request.formData();
    const evaluationId = String(form.get("evaluationId") ?? "");
    const reason = String(form.get("reason") ?? "");
    try {
      await runtime.runPromise(
        reopenEvaluation({ actor, evaluationId, reason })
      );
      return { success: true };
    } catch (error) {
      return toActionFailure(error);
    }
  },
} satisfies Actions;
