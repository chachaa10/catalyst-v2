import { auditForTarget } from "@catalyst-v2/core/audit";
import {
  assignCase,
  getCase,
  listAuditors,
  reassignCase,
  reopenCase,
} from "@catalyst-v2/core/verification";
import { error, fail } from "@sveltejs/kit";
import { z } from "zod";

import { feedback, fill } from "#lib/feedback/register.ts";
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

const fieldText = (form: FormData, name: string) =>
  String(form.get(name) ?? "");

/** The record and its audit trail, returned with each confirmed decision. */
const refreshCase = async (
  actor: Awaited<ReturnType<typeof loadAdminActor>>["actor"],
  caseId: string
) => {
  const [caseRow, audit] = await Promise.all([
    runtime.runPromise(getCase({ actor, caseId })),
    runtime.runPromise(
      auditForTarget({ actor, targetId: caseId, targetType: "case" })
    ),
  ]);
  return { audit, caseRow };
};

export const load = (async ({ parent, params }) => {
  const { actor } = await parent();
  if (!actor) {
    error(401, "Unauthorized");
  }
  const can = loadCan(actor);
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
    audit,
    auditors,
    canAssign,
    canReopen: can("case", "reopen"),
    caseRow,
    values: {
      auditorId: "",
      mode: caseRow.auditorId ? ("reassign" as const) : ("assign" as const),
      reason: "",
    },
  };
}) satisfies PageServerLoad;

export const actions = {
  assign: async ({ params, request }) => {
    const { actor } = await loadAdminActor(request.headers);
    const form = await request.formData();
    const parsed = assignAuditorSchema.safeParse({
      auditorId: fieldText(form, "auditorId"),
      mode: fieldText(form, "mode"),
      reason: fieldText(form, "reason"),
    });
    if (!parsed.success) {
      return fail(400, {
        errors: z.flattenError(parsed.error).fieldErrors,
        notice: null,
        values: Object.fromEntries(form),
      });
    }
    const entry = assignEntries[parsed.data.mode];
    const reason = parsed.data.reason.trim();
    if (parsed.data.mode === "reassign" && reason.length === 0) {
      return fail(400, {
        error: fill(entry.failure, { reason: "The reason is needed." }),
        notice: null,
      });
    }
    const result = await runServerEffect(
      parsed.data.mode === "reassign"
        ? reassignCase({
            actor,
            auditorId: parsed.data.auditorId,
            caseId: params.id,
            reason,
          })
        : assignCase({
            actor,
            auditorId: parsed.data.auditorId,
            caseId: params.id,
          })
    );
    if (!result.ok) {
      return fail(appErrorStatus(result.error), {
        error: fill(entry.failure, { reason: appErrorMessage(result.error) }),
        notice: null,
      });
    }
    return {
      announce: entry.announce,
      notice: fill(entry.success, {
        name: result.value.auditorName ?? "the auditor",
      }),
      ...(await refreshCase(actor, params.id)),
    };
  },
  reopen: async ({ params, request }) => {
    const { actor } = await loadAdminActor(request.headers);
    const form = await request.formData();
    const parsed = reopenCaseSchema.safeParse({
      reason: fieldText(form, "reason"),
    });
    if (!parsed.success) {
      return fail(400, {
        errors: z.flattenError(parsed.error).fieldErrors,
        notice: null,
      });
    }
    const result = await runServerEffect(
      reopenCase({ actor, caseId: params.id, reason: parsed.data.reason })
    );
    if (!result.ok) {
      return fail(appErrorStatus(result.error), {
        error: fill(feedback.reopenCase.failure, {
          reason: appErrorMessage(result.error),
        }),
        notice: null,
      });
    }
    return {
      announce: feedback.reopenCase.announce,
      notice: feedback.reopenCase.success,
      ...(await refreshCase(actor, params.id)),
    };
  },
} satisfies Actions;
