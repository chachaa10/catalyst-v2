import {
  interviewModeSchema,
  reviewApplicationSchema,
  sendOfferSchema,
} from "@catalyst-v2/core/applications/contract";
import { fail } from "@sveltejs/kit";

import { manilaDateToIso, manilaDateTimeToIso } from "#lib/ojt/manila.js";
import { actorForRequest } from "#lib/server/ojt/actor.server.js";
import {
  getCompanyApplication,
  ojtFailureStatus,
  requireOjt,
  reviewCompanyApplication,
  scheduleInterview,
  sendOffer,
  withdrawCompanyOffer,
} from "#lib/server/ojt/marketplace.server.js";

import type { Actions, PageServerLoad } from "./$types";

export const load = (async ({ parent, params }) => {
  const { actor } = await parent();

  return {
    application: requireOjt(
      await getCompanyApplication({ actor, applicationId: params.id })
    ),
    /**
     * The core `ApplicationDetail` holds the offer state and no offer id, and
     * `withdrawOffer` needs that id. The screen states the gap.
     */
    offerId: null as string | null,
  };
}) satisfies PageServerLoad;

export const actions = {
  interview: async ({ locals, params, request }) => {
    const actor = await actorForRequest(locals.session, "employer");
    const body = await request.formData();

    const scheduledAt = manilaDateTimeToIso(
      String(body.get("scheduledAt") ?? "")
    );
    if (!scheduledAt) {
      return fail(400, { message: "Pick the interview date and time." });
    }

    const parsed = interviewModeSchema.safeParse(body.get("mode") ?? "onsite");
    if (!parsed.success) {
      return fail(400, { message: "Choose the interview mode." });
    }

    const notes = String(body.get("notes") ?? "").trim();

    const result = await scheduleInterview({
      actor,
      applicationId: params.id,
      mode: parsed.data,
      notes: notes.length > 0 ? notes : null,
      scheduledAt,
    });

    if (!result.ok) {
      return fail(ojtFailureStatus(result.failure), {
        message: result.failure.message,
      });
    }

    return {
      message: "The interview is on record. The student sees the time.",
    };
  },
  offer: async ({ locals, params, request }) => {
    const actor = await actorForRequest(locals.session, "employer");
    const body = await request.formData();

    const responseDeadline = manilaDateToIso(
      String(body.get("responseDeadline") ?? "")
    );
    if (!responseDeadline) {
      return fail(400, { message: "Pick the answer deadline." });
    }

    const parsed = sendOfferSchema.safeParse({
      applicationId: params.id,
      responseDeadline,
    });
    if (!parsed.success) {
      return fail(400, {
        message: parsed.error.issues[0]?.message ?? "Check the deadline.",
      });
    }

    const result = await sendOffer({
      actor,
      applicationId: parsed.data.applicationId,
      responseDeadline: parsed.data.responseDeadline,
    });

    if (!result.ok) {
      return fail(ojtFailureStatus(result.failure), {
        message: result.failure.message,
      });
    }

    return {
      message:
        "The offer is open. Acceptance is not clearance to start. The adviser checks the folder.",
    };
  },
  review: async ({ locals, params, request }) => {
    const actor = await actorForRequest(locals.session, "employer");
    const body = await request.formData();
    const note = String(body.get("note") ?? "").trim();

    const parsed = reviewApplicationSchema.safeParse({
      applicationId: params.id,
      note: note.length > 0 ? note : undefined,
      status: body.get("status") ?? "",
    });
    if (!parsed.success) {
      return fail(400, {
        message: parsed.error.issues[0]?.message ?? "Choose a review state.",
      });
    }

    const result = await reviewCompanyApplication({
      actor,
      applicationId: parsed.data.applicationId,
      note: parsed.data.note ?? null,
      status: parsed.data.status,
    });

    if (!result.ok) {
      return fail(ojtFailureStatus(result.failure), {
        message: result.failure.message,
      });
    }

    return { message: "The application state is saved. The student sees it." };
  },
  withdrawOffer: async ({ locals, request }) => {
    const actor = await actorForRequest(locals.session, "employer");
    const body = await request.formData();
    const offerId = String(body.get("offerId") ?? "").trim();
    const reason = String(body.get("reason") ?? "").trim();

    if (offerId.length === 0) {
      return fail(409, {
        message:
          "The server does not publish the offer id on the application yet, so Catalyst cannot withdraw the offer. Nothing changed.",
      });
    }

    const result = await withdrawCompanyOffer({ actor, offerId, reason });

    if (!result.ok) {
      return fail(ojtFailureStatus(result.failure), {
        message: result.failure.message,
      });
    }

    return {
      message:
        "The offer is withdrawn. The application returns to the shortlist.",
    };
  },
} satisfies Actions;
