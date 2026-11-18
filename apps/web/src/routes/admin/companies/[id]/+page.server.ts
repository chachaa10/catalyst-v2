import { auditForTarget } from "@catalyst-v2/core/audit";
import { decideCompany, getCompany } from "@catalyst-v2/core/organizations";
import type { CompanyStatus } from "@catalyst-v2/core/organizations";
import { fail, message, superValidate } from "sveltekit-superforms";
import type { ErrorStatus } from "sveltekit-superforms";
import { zod4 } from "sveltekit-superforms/adapters";

import { feedback, fill } from "#lib/feedback/register.ts";
import { toActionFailure } from "#lib/server/action.js";
import { loadAdminActor } from "#lib/server/admin-actor.js";
import { appErrorMessage } from "#lib/server/admin.server.js";
import { runServerEffect } from "#lib/server/effect-result.server.js";
import { loadCan } from "#lib/server/permission.js";
import { runtime } from "#lib/server/runtime.server.js";

import type { Actions, PageServerLoad } from "./$types";
import type { DecisionOption } from "./schema.js";
import { companyDecisionFormSchema } from "./schema.js";

/** The decision list for one status. A rejected company waits for the employer. */
const optionsFor = (status: CompanyStatus): DecisionOption[] => {
  if (status === "pending") {
    return [
      {
        action: "decide",
        decision: "approve",
        label: "Approve",
        reason: "none",
      },
      {
        action: "decide",
        decision: "reject",
        label: "Reject",
        reason: "required",
      },
    ];
  }
  if (status === "approved") {
    return [
      {
        action: "suspend",
        decision: "suspend",
        label: "Suspend",
        reason: "required",
      },
    ];
  }
  if (status === "suspended") {
    return [
      {
        action: "reinstate",
        decision: "reinstate",
        label: "Reinstate",
        reason: "required",
      },
    ];
  }
  return [];
};

const entries = {
  approve: feedback.approveCompany,
  reinstate: feedback.reinstateCompany,
  reject: feedback.rejectCompany,
  suspend: feedback.suspendCompany,
} as const;

export const load = (async ({ parent, params }) => {
  const { actor } = await parent();
  const can = await loadCan(actor);
  const company = await runtime.runPromise(
    getCompany({ actor, companyId: params.id })
  );
  const audit = await runtime.runPromise(
    auditForTarget({
      actor,
      targetId: params.id,
      targetType: "company",
    })
  );
  const decisionOptions = optionsFor(company.status).filter((option) =>
    can("company", option.action)
  );
  return {
    audit,
    company,
    decisionOptions,
    decideForm: await superValidate(
      { decision: decisionOptions[0]?.decision ?? "approve", reason: "" },
      zod4(companyDecisionFormSchema)
    ),
  };
}) satisfies PageServerLoad;

export const actions = {
  decide: async ({ params, request }) => {
    const { actor } = await loadAdminActor(request.headers);
    const decideForm = await superValidate(
      request,
      zod4(companyDecisionFormSchema)
    );
    if (!decideForm.valid) {
      return fail(400, { announce: undefined, decideForm, notice: undefined });
    }
    const result = await runServerEffect(
      decideCompany({
        actor,
        companyId: params.id,
        decision: decideForm.data.decision,
        reason: decideForm.data.reason,
      })
    );
    const entry = entries[decideForm.data.decision];
    if (!result.ok) {
      const failure = toActionFailure(result.error);
      return message(
        decideForm,
        fill(entry.failure, { reason: appErrorMessage(result.error) }),
        { status: failure.status as ErrorStatus }
      );
    }
    return { announce: entry.announce, decideForm, notice: entry.success };
  },
} satisfies Actions;
