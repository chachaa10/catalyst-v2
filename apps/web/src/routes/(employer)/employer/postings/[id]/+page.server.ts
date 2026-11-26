import { fail } from "@sveltejs/kit";

import { actorForRequest } from "#lib/server/ojt/actor.server.js";
import {
  closeOwnPosting,
  getOwnPosting,
  ojtFailureStatus,
  publishOwnPosting,
  requireOjt,
} from "#lib/server/ojt/gateway.server.js";

import type { Actions, PageServerLoad } from "./$types";

export const load = (async ({ parent, params }) => {
  const { actor } = await parent();

  return {
    posting: requireOjt(await getOwnPosting({ actor, postingId: params.id })),
  };
}) satisfies PageServerLoad;

export const actions = {
  close: async ({ locals, params, request }) => {
    const actor = await actorForRequest(locals.session, "employer");
    const body = await request.formData();
    const reason = String(body.get("reason") ?? "").trim();

    if (reason.length < 5) {
      return fail(400, {
        message: "State the reason in 5 characters or more.",
      });
    }

    const result = await closeOwnPosting({
      actor,
      postingId: params.id,
      reason,
    });

    if (!result.ok) {
      return fail(ojtFailureStatus(result.failure), {
        message: result.failure.message,
      });
    }

    return { notice: "The posting is closed. The reason stays on record." };
  },
  publish: async ({ locals, params }) => {
    const actor = await actorForRequest(locals.session, "employer");
    const result = await publishOwnPosting({ actor, postingId: params.id });

    if (!result.ok) {
      return fail(ojtFailureStatus(result.failure), {
        message: result.failure.message,
      });
    }

    return {
      notice: "The posting is published. Students see it in their program.",
    };
  },
} satisfies Actions;
