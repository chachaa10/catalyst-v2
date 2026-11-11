import { getCase, reopenCase } from "@catalyst-v2/core/verification";

import { toActionFailure } from "../../../../lib/server/action";
import { loadAdminActor } from "../../../../lib/server/admin-actor";
import { runtime } from "../../../../lib/server/runtime.server";
import type { Actions, PageServerLoad } from "./$types";

export const load = (async ({ params, request }) => {
  const { actor } = await loadAdminActor(request.headers);
  const caseRow = await runtime.runPromise(
    getCase({ actor, caseId: params.id })
  );
  return { caseRow };
}) satisfies PageServerLoad;

export const actions = {
  reopen: async ({ params, request }) => {
    const { actor } = await loadAdminActor(request.headers);
    const form = await request.formData();
    const reason = String(form.get("reason") ?? "");
    try {
      await runtime.runPromise(
        reopenCase({ actor, caseId: params.id, reason })
      );
      return { success: true };
    } catch (error) {
      return toActionFailure(error);
    }
  },
} satisfies Actions;
