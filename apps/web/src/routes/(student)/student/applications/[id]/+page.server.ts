import { fail } from "@sveltejs/kit";

import { actorForRequest } from "#lib/server/ojt/actor.server.js";
import {
  getOwnApplication,
  ojtFailureStatus,
  requireOjt,
  respondToOwnOffer,
  withdrawOwnApplication,
} from "#lib/server/ojt/marketplace.server.js";

import type { Actions, PageServerLoad } from "./$types";

export const load = (async ({ parent, params }) => {
  const { actor } = await parent();

  return {
    application: requireOjt(
      await getOwnApplication({ actor, applicationId: params.id })
    ),
    /**
     * The core `ApplicationDetail` holds the offer state, the deadline, and no
     * offer id. `respondToOffer` needs that id, so the screen states the gap
     * instead of offering a control that cannot work.
     */
    offerId: null as string | null,
  };
}) satisfies PageServerLoad;

export const actions = {
  respond: async ({ locals, request }) => {
    const actor = await actorForRequest(locals.session, "student");
    const body = await request.formData();
    const response = body.get("response") === "decline" ? "decline" : "accept";
    const offerId = String(body.get("offerId") ?? "").trim();

    if (offerId.length === 0) {
      return fail(409, {
        message:
          "The server does not publish the offer id on the application yet, so Catalyst cannot record the answer. Nothing changed.",
      });
    }

    const result = await respondToOwnOffer({ actor, offerId, response });

    if (!result.ok) {
      return fail(ojtFailureStatus(result.failure), {
        message: result.failure.message,
      });
    }

    return {
      message:
        response === "accept"
          ? "You accepted the offer. The company gives you the signed acceptance form. The adviser checks the folder next."
          : "You declined the offer. The company sees the answer.",
    };
  },
  withdraw: async ({ locals, params, request }) => {
    const actor = await actorForRequest(locals.session, "student");
    const body = await request.formData();
    const reason = String(body.get("reason") ?? "").trim();

    if (reason.length < 5) {
      return fail(400, {
        message: "State the reason in 5 characters or more.",
      });
    }

    const result = await withdrawOwnApplication({
      actor,
      applicationId: params.id,
      reason,
    });

    if (!result.ok) {
      return fail(ojtFailureStatus(result.failure), {
        message: result.failure.message,
      });
    }

    return { message: "You withdrew the application." };
  },
} satisfies Actions;
