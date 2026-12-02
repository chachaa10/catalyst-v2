import {
  dataRequestSchoolDayLimit,
  decideDataRequest,
  isDataRequestStatus,
  listDataRequests,
} from "@catalyst-v2/core/reporting";
import type { DataRequestRow } from "@catalyst-v2/core/reporting";
import { error, fail } from "@sveltejs/kit";
import { z } from "zod";

import { feedback, fill } from "#lib/feedback/register.js";
import { appErrorMessage, appErrorStatus } from "#lib/server/admin.server.js";
import { runServerEffect } from "#lib/server/effect-result.server.js";
import { loadCan, requirePermission } from "#lib/server/permission.js";

import { requestAdminActor } from "../home.server.js";
import type { Actions, PageServerLoad } from "./$types";
import { dataRequestDecisionSchema } from "./schema.js";

const entries = {
  approved: feedback.approveDataRequest,
  rejected: feedback.rejectDataRequest,
} as const;

export const load = (async ({ parent, url }) => {
  const layout = await parent();
  const { actor } = layout;
  if (!actor) {
    error(401, "Unauthorized");
  }
  await requirePermission({
    action: "read",
    actor,
    resource: "data_request",
    targetType: "data_request",
  });

  const statusParam = (url.searchParams.get("status") ?? "").trim();
  const status = isDataRequestStatus(statusParam) ? statusParam : "";

  const listed = await runServerEffect(
    listDataRequests({ actor, now: new Date(), status: status || null })
  );
  if (!listed.ok) {
    error(appErrorStatus(listed.error), appErrorMessage(listed.error));
  }

  const can = loadCan(actor);
  return {
    canDecide: can("data_request", "decide"),
    limit: dataRequestSchoolDayLimit,
    rows: listed.value,
    scope: {
      assignmentId: actor.assignmentId,
      role: actor.role,
      userId: actor.userId,
    },
    status,
    values: { actionTaken: "", decision: "approved", id: "", reason: "" },
  };
}) satisfies PageServerLoad;

const fieldText = (form: FormData, name: string) =>
  String(form.get(name) ?? "");

export const actions = {
  decide: async ({ locals, request }) => {
    const actor = await requestAdminActor(locals);
    const form = await request.formData();
    const parsed = dataRequestDecisionSchema.safeParse({
      actionTaken: fieldText(form, "actionTaken"),
      decision: fieldText(form, "decision"),
      id: fieldText(form, "id"),
      reason: fieldText(form, "reason"),
    });
    await requirePermission({
      action: "decide",
      actor,
      resource: "data_request",
      targetId: parsed.success ? parsed.data.id : null,
      targetType: "data_request",
    });
    if (!parsed.success) {
      return fail(400, {
        announce: "",
        errors: z.flattenError(parsed.error).fieldErrors,
        notice: null,
      });
    }

    const result = await runServerEffect(
      decideDataRequest({
        actionTaken: parsed.data.actionTaken,
        actor,
        decision: parsed.data.decision,
        id: parsed.data.id,
        now: new Date(),
        reason: parsed.data.reason,
      })
    );

    const entry = entries[parsed.data.decision];
    if (!result.ok) {
      return fail(appErrorStatus(result.error), {
        announce: "",
        error: fill(entry.failure, {
          reason: appErrorMessage(result.error),
        }),
        notice: {
          text: fill(entry.failure, {
            reason: appErrorMessage(result.error),
          }),
          tone: "error" as const,
        },
      });
    }

    return {
      announce: entry.announce,
      notice: { text: entry.success, tone: "success" as const },
      outcome: {
        row: result.value as DataRequestRow,
        status: "changed" as const,
      },
    };
  },
} satisfies Actions;
