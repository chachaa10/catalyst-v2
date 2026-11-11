import { decideCompany, getCompany } from "@catalyst-v2/core/organizations";

import { toActionFailure } from "../../../../lib/server/action";
import { loadAdminActor } from "../../../../lib/server/admin-actor";
import { runtime } from "../../../../lib/server/runtime.server";
import type { Actions, PageServerLoad } from "./$types";

export const load = (async ({ params, request }) => {
  const { actor } = await loadAdminActor(request.headers);
  const company = await runtime.runPromise(
    getCompany({ actor, companyId: params.id })
  );
  return { company };
}) satisfies PageServerLoad;

export const actions = {
  decide: async ({ params, request }) => {
    const { actor } = await loadAdminActor(request.headers);
    const form = await request.formData();
    const decision = String(form.get("decision") ?? "");
    const reason = String(form.get("reason") ?? "");
    if (
      decision !== "approve" &&
      decision !== "reject" &&
      decision !== "suspend" &&
      decision !== "reinstate"
    ) {
      return toActionFailure(new Error("Bad decision."));
    }
    try {
      await runtime.runPromise(
        decideCompany({
          actor,
          companyId: params.id,
          decision,
          reason,
        })
      );
      return { success: true };
    } catch (error) {
      return toActionFailure(error);
    }
  },
} satisfies Actions;
