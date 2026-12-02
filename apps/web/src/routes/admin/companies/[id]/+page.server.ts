import { auditForTarget } from "@catalyst-v2/core/audit";
import { decideCompany, getCompany } from "@catalyst-v2/core/organizations";
import type { CompanyStatus } from "@catalyst-v2/core/organizations";
import { error, fail } from "@sveltejs/kit";
import { z } from "zod";

import { feedback, fill } from "#lib/feedback/register.ts";
import { loadAdminActor } from "#lib/server/admin-actor.js";
import { appErrorMessage, appErrorStatus } from "#lib/server/admin.server.js";
import { runServerEffect } from "#lib/server/effect-result.server.js";
import { loadCan } from "#lib/server/permission.js";
import { runtime } from "#lib/server/runtime.server.js";

import type { Actions, PageServerLoad } from "./$types";
import type { DecisionOption } from "./schema.js";
import { companyDecisionFormSchema } from "./schema.js";

/**
 * The decision list for one status. The Company Auditor approves or rejects a
 * registration. The Admin keeps the recruitment exception: suspend and
 * reinstate. See AUD-WF-002.
 */
const optionsFor = (status: CompanyStatus): DecisionOption[] => {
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
  if (!actor) {
    error(401, "Unauthorized");
  }
  const can = loadCan(actor);
  const company = await runtime.runPromise(
    getCompany({ actor, companyId: params.id })
  );
  const audit = await runtime.runPromise(
    auditForTarget({ actor, targetId: params.id, targetType: "company" })
  );
  const decisionOptions = optionsFor(company.status).filter((option) =>
    can("company", option.action)
  );
  return {
    audit,
    company,
    decisionOptions,
    values: {
      decision: decisionOptions[0]?.decision ?? "approve",
      reason: "",
    },
  };
}) satisfies PageServerLoad;

export const actions = {
  decide: async ({ params, request }) => {
    const { actor } = await loadAdminActor(request.headers);
    const form = await request.formData();
    const parsed = companyDecisionFormSchema.safeParse({
      decision: String(form.get("decision") ?? ""),
      reason: String(form.get("reason") ?? ""),
    });
    if (!parsed.success) {
      return fail(400, {
        errors: z.flattenError(parsed.error).fieldErrors,
        notice: null,
      });
    }
    const result = await runServerEffect(
      decideCompany({
        actor,
        companyId: params.id,
        decision: parsed.data.decision,
        reason: parsed.data.reason,
      })
    );
    const entry = entries[parsed.data.decision];
    if (!result.ok) {
      return fail(appErrorStatus(result.error), {
        error: fill(entry.failure, { reason: appErrorMessage(result.error) }),
        notice: null,
      });
    }
    const [company, audit] = await Promise.all([
      runtime.runPromise(getCompany({ actor, companyId: params.id })),
      runtime.runPromise(
        auditForTarget({ actor, targetId: params.id, targetType: "company" })
      ),
    ]);
    return { announce: entry.announce, audit, company, notice: entry.success };
  },
} satisfies Actions;
