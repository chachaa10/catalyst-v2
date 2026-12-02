import { recordSensitiveRead } from "@catalyst-v2/core/audit";
import {
  endPlacement,
  getPlacement,
  listAdvisers,
  reassignPlacementAdviser,
} from "@catalyst-v2/core/placements";
import { error, fail } from "@sveltejs/kit";
import { z } from "zod";

import { feedback, fill } from "#lib/feedback/register.ts";
import { loadAdminActor } from "#lib/server/admin-actor.js";
import { appErrorMessage, appErrorStatus } from "#lib/server/admin.server.js";
import { runServerEffect } from "#lib/server/effect-result.server.js";
import { loadCan, requirePermission } from "#lib/server/permission.js";
import { runtime } from "#lib/server/runtime.server.js";

import type { Actions, PageServerLoad } from "./$types";
import { endPlacementSchema, reassignPlacementSchema } from "./schema.js";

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
  const can = loadCan(actor);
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
  return {
    advisers,
    canEnd: can("placement", "end"),
    canMove: can("placement", "move"),
    placement,
    values: {
      end: { effectiveDate: "", placementId: placement.id, reason: "" },
      move: { adviserId: "", placementId: placement.id, reason: "" },
    },
  };
}) satisfies PageServerLoad;

export const actions = {
  end: async ({ request }) => {
    const { actor } = await loadAdminActor(request.headers);
    const form = await request.formData();
    const parsed = endPlacementSchema.safeParse({
      effectiveDate: String(form.get("effectiveDate") ?? ""),
      placementId: String(form.get("placementId") ?? ""),
      reason: String(form.get("reason") ?? ""),
    });
    if (!parsed.success) {
      return fail(400, {
        errors: z.flattenError(parsed.error).fieldErrors,
        notice: null,
      });
    }
    const result = await runServerEffect(
      endPlacement({
        actor,
        effectiveDate: parsed.data.effectiveDate,
        placementId: parsed.data.placementId,
        reason: parsed.data.reason,
      })
    );
    if (!result.ok) {
      return fail(appErrorStatus(result.error), {
        error: fill(feedback.endPlacement.failure, {
          reason: appErrorMessage(result.error),
        }),
        notice: notice(
          fill(feedback.endPlacement.failure, {
            reason: appErrorMessage(result.error),
          }),
          "error"
        ),
      });
    }
    const placement = await runtime.runPromise(
      getPlacement({ actor, placementId: parsed.data.placementId })
    );
    return {
      announce: feedback.endPlacement.announce,
      notice: notice(feedback.endPlacement.success, "success"),
      placement,
    };
  },

  reassign: async ({ request }) => {
    const { actor } = await loadAdminActor(request.headers);
    const form = await request.formData();
    const parsed = reassignPlacementSchema.safeParse({
      adviserId: String(form.get("adviserId") ?? ""),
      placementId: String(form.get("placementId") ?? ""),
      reason: String(form.get("reason") ?? ""),
    });
    if (!parsed.success) {
      return fail(400, {
        errors: z.flattenError(parsed.error).fieldErrors,
        notice: null,
      });
    }
    const result = await runServerEffect(
      reassignPlacementAdviser({
        actor,
        adviserId: parsed.data.adviserId,
        placementId: parsed.data.placementId,
        reason: parsed.data.reason,
      })
    );
    if (!result.ok) {
      const text = fill(feedback.movePlacement.failure, {
        reason: appErrorMessage(result.error),
      });
      return fail(appErrorStatus(result.error), {
        error: text,
        notice: notice(text, "error"),
      });
    }
    const placement = await runtime.runPromise(
      getPlacement({ actor, placementId: parsed.data.placementId })
    );
    return {
      announce: feedback.movePlacement.announce,
      notice: notice(
        fill(feedback.movePlacement.success, {
          name: result.value.adviserName,
        }),
        "success"
      ),
      placement,
    };
  },
} satisfies Actions;
