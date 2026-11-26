import {
  dataRequestSchoolDayLimit,
  decideDataRequest,
  isDataRequestStatus,
  listDataRequests,
} from "@catalyst-v2/core/reporting";
import { error, fail } from "@sveltejs/kit";
import { superValidate } from "sveltekit-superforms";
import { zod4 } from "sveltekit-superforms/adapters";

import { feedback, fill } from "#lib/feedback/register.js";
import { loadAdminActor } from "#lib/server/admin-actor.js";
import { appErrorMessage, appErrorStatus } from "#lib/server/admin.server.js";
import { runServerEffect } from "#lib/server/effect-result.server.js";
import { loadCan, requirePermission } from "#lib/server/permission.js";

import type { Actions, PageServerLoad } from "./$types";
import { dataRequestDecisionSchema } from "./schema.js";

const entries = {
  approved: feedback.approveDataRequest,
  rejected: feedback.rejectDataRequest,
} as const;

export const load = (async ({ request, url }) => {
  const { actor } = await loadAdminActor(request.headers);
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
    decisionForm: await superValidate(
      { actionTaken: "", decision: "approved", id: "", reason: "" },
      zod4(dataRequestDecisionSchema),
      { errors: false }
    ),
    limit: dataRequestSchoolDayLimit,
    rows: listed.value,
    status,
  };
}) satisfies PageServerLoad;

export const actions = {
  decide: async ({ request }) => {
    const { actor } = await loadAdminActor(request.headers);
    const decisionForm = await superValidate(
      request,
      zod4(dataRequestDecisionSchema)
    );
    await requirePermission({
      action: "decide",
      actor,
      resource: "data_request",
      targetId: decisionForm.data.id || null,
      targetType: "data_request",
    });

    if (!decisionForm.valid) {
      return fail(400, { announce: "", decisionForm, notice: null });
    }

    const result = await runServerEffect(
      decideDataRequest({
        actionTaken: decisionForm.data.actionTaken,
        actor,
        decision: decisionForm.data.decision,
        id: decisionForm.data.id,
        now: new Date(),
        reason: decisionForm.data.reason,
      })
    );

    const entry = entries[decisionForm.data.decision];
    if (!result.ok) {
      return fail(appErrorStatus(result.error), {
        announce: "",
        decisionForm,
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
      decisionForm,
      notice: { text: entry.success, tone: "success" as const },
    };
  },
} satisfies Actions;
