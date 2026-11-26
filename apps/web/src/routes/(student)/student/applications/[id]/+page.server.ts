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

export const load = (async ({ parent, params, url }) => {
  const { actor } = await parent();
  const application = requireOjt(
    await getOwnApplication({ actor, applicationId: params.id })
  );

  return {
    application,
    offerId: application.offerId,
    receipt: url.searchParams.get("receipt") === "1",
    search: (url.searchParams.get("search") ?? "").trim(),
  };
}) satisfies PageServerLoad;

export const actions = {
  respond: async ({ locals, params, request }) => {
    const actor = await actorForRequest(locals.session, "student");
    const body = await request.formData();
    const response = body.get("response") === "decline" ? "decline" : "accept";
    const offerId = String(body.get("offerId") ?? "").trim();

    if (offerId.length === 0) {
      return fail(409, {
        message:
          "This page holds no open offer to answer. Reload the page and try again.",
      });
    }

    // Recheck the page record before the commit. A stale tab can hold an old
    // offer id after the company withdraws the offer or the student answers.
    const current = await getOwnApplication({
      actor,
      applicationId: params.id,
    });
    if (!current.ok) {
      return fail(ojtFailureStatus(current.failure), {
        message: current.failure.message,
      });
    }
    if (current.value.offerId !== offerId) {
      return fail(409, {
        message:
          "The offer changed since this page opened. Reload the page to read the current state.",
      });
    }

    const result = await respondToOwnOffer({ actor, offerId, response });

    if (!result.ok) {
      return fail(ojtFailureStatus(result.failure), {
        message: result.failure.message,
      });
    }

    return {
      notice:
        response === "accept"
          ? "You accepted the offer. Your OJT Adviser checks the initial folder next. This acceptance is not clearance to start OJT."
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

    return {
      notice:
        "You withdrew the application. The company sees that you withdrew.",
    };
  },
} satisfies Actions;
