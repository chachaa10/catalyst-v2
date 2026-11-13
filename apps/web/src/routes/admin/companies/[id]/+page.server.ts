import { decideCompany, getCompany } from "@catalyst-v2/core/organizations";
import { fail, message, superValidate } from "sveltekit-superforms";
import type { ErrorStatus } from "sveltekit-superforms";
import { zod4 } from "sveltekit-superforms/adapters";

import { toActionFailure } from "../../../../lib/server/action";
import { loadAdminActor } from "../../../../lib/server/admin-actor";
import { runServerEffect } from "../../../../lib/server/effect-result.server";
import { runtime } from "../../../../lib/server/runtime.server";
import type { Actions, PageServerLoad } from "./$types";
import { decideCompanySchema } from "./schema.js";
import type { DecideCompanyInput } from "./schema.js";

const optionsForStatus = (
  status: string
): { label: string; value: DecideCompanyInput["decision"] }[] => {
  if (status === "pending") {
    return [
      { label: "Approve company", value: "approve" },
      { label: "Reject company", value: "reject" },
    ];
  }
  if (status === "approved") {
    return [{ label: "Suspend company", value: "suspend" }];
  }
  if (status === "suspended") {
    return [{ label: "Reinstate company", value: "reinstate" }];
  }
  return [];
};

export const load = (async ({ params, request }) => {
  const { actor } = await loadAdminActor(request.headers);
  const company = await runtime.runPromise(
    getCompany({ actor, companyId: params.id })
  );
  const decisionOptions = optionsForStatus(company.status);
  return {
    company,
    decideForm: await superValidate(
      { decision: decisionOptions[0]?.value ?? "", reason: "" },
      zod4(decideCompanySchema)
    ),
    decisionOptions,
  };
}) satisfies PageServerLoad;

export const actions = {
  decide: async ({ params, request }) => {
    const { actor } = await loadAdminActor(request.headers);
    const decideForm = await superValidate(request, zod4(decideCompanySchema));
    if (!decideForm.valid) {
      return fail(400, { decideForm });
    }
    if (decideForm.data.decision !== "approve" && !decideForm.data.reason) {
      return message(decideForm, "Enter a reason for this decision.", {
        status: 400,
      });
    }
    const result = await runServerEffect(
      decideCompany({
        actor,
        companyId: params.id,
        decision: decideForm.data.decision,
        reason: decideForm.data.reason,
      })
    );
    if (!result.ok) {
      const failure = toActionFailure(result.error);
      return message(decideForm, String(failure.data.message), {
        status: failure.status as ErrorStatus,
      });
    }
    return { decideForm, success: true };
  },
} satisfies Actions;
