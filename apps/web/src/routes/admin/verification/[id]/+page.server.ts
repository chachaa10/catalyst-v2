import { auditForTarget } from "@catalyst-v2/core/audit";
import {
  assignCase,
  getCase,
  listAuditors,
  reassignCase,
  reopenCase,
} from "@catalyst-v2/core/verification";
import { error } from "@sveltejs/kit";
import { fail, message, superValidate } from "sveltekit-superforms";
import type { ErrorStatus } from "sveltekit-superforms";
import { zod4 } from "sveltekit-superforms/adapters";

import { feedback, fill } from "#lib/feedback/register.ts";
import { toActionFailure } from "#lib/server/action.js";
import { loadAdminActor } from "#lib/server/admin-actor.js";
import { appErrorMessage, appErrorStatus } from "#lib/server/admin.server.js";
import { runServerEffect } from "#lib/server/effect-result.server.js";
import { loadCan } from "#lib/server/permission.js";
import { runtime } from "#lib/server/runtime.server.js";

import type { Actions, PageServerLoad } from "./$types";
import { assignAuditorSchema, reopenCaseSchema } from "./schema.js";

const assignEntries = {
  assign: feedback.assignAuditor,
  reassign: feedback.reassignAuditor,
} as const;

export const load = (async ({ parent, params }) => {
  const { actor } = await parent();
  const can = await loadCan(actor);
  const result = await runServerEffect(getCase({ actor, caseId: params.id }));
  if (!result.ok) {
    error(appErrorStatus(result.error), appErrorMessage(result.error));
  }
  const caseRow = result.value;
  const canAssign = can("case", "assign");
  const auditors = canAssign
    ? await runtime.runPromise(listAuditors({ actor }))
    : [];
  const audit = await runtime.runPromise(
    auditForTarget({ actor, targetId: caseRow.id, targetType: "case" })
  );
  return {
    assignForm: await superValidate(
      {
        auditorId: "",
        mode: caseRow.auditorId ? "reassign" : "assign",
        reason: "",
      },
      zod4(assignAuditorSchema),
      { errors: false, id: "assign" }
    ),
    audit,
    auditors,
    canAssign,
    canReopen: can("case", "reopen"),
    caseRow,
    reopenForm: await superValidate({ reason: "" }, zod4(reopenCaseSchema), {
      errors: false,
      id: "reopen",
    }),
  };
}) satisfies PageServerLoad;

export const actions = {
  assign: async ({ params, request }) => {
    const { actor } = await loadAdminActor(request.headers);
    const assignForm = await superValidate(request, zod4(assignAuditorSchema));
    if (!assignForm.valid) {
      return fail(400, { announce: undefined, assignForm, notice: undefined });
    }
    const entry = assignEntries[assignForm.data.mode];
    const reason = assignForm.data.reason.trim();
    if (assignForm.data.mode === "reassign" && reason.length === 0) {
      return message(
        assignForm,
        fill(entry.failure, { reason: "The reason is needed." }),
        {
          status: 400,
        }
      );
    }
    const result = await runServerEffect(
      assignForm.data.mode === "reassign"
        ? reassignCase({
            actor,
            auditorId: assignForm.data.auditorId,
            caseId: params.id,
            reason,
          })
        : assignCase({
            actor,
            auditorId: assignForm.data.auditorId,
            caseId: params.id,
          })
    );
    if (!result.ok) {
      const failure = toActionFailure(result.error);
      return message(
        assignForm,
        fill(entry.failure, { reason: appErrorMessage(result.error) }),
        { status: failure.status as ErrorStatus }
      );
    }
    return {
      announce: entry.announce,
      assignForm,
      notice: fill(entry.success, {
        name: result.value.auditorName ?? "the auditor",
      }),
    };
  },
  reopen: async ({ params, request }) => {
    const { actor } = await loadAdminActor(request.headers);
    const reopenForm = await superValidate(request, zod4(reopenCaseSchema));
    if (!reopenForm.valid) {
      return fail(400, { announce: undefined, notice: undefined, reopenForm });
    }
    const result = await runServerEffect(
      reopenCase({
        actor,
        caseId: params.id,
        reason: reopenForm.data.reason,
      })
    );
    if (!result.ok) {
      const failure = toActionFailure(result.error);
      return message(
        reopenForm,
        fill(feedback.reopenCase.failure, {
          reason: appErrorMessage(result.error),
        }),
        { status: failure.status as ErrorStatus }
      );
    }
    return {
      announce: feedback.reopenCase.announce,
      notice: feedback.reopenCase.success,
      reopenForm,
    };
  },
} satisfies Actions;
