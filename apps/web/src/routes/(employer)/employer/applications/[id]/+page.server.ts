import { fail } from "@sveltejs/kit";

import { actorForRequest } from "#lib/server/ojt/actor.server.js";
import {
  getCompanyApplication,
  ojtFailureStatus,
  rejectCompanyApplication,
  requireOjt,
  scheduleInterview,
  sendOffer,
  withdrawCompanyOffer,
} from "#lib/server/ojt/gateway.server.js";

import type { Actions, PageServerLoad } from "./$types";

export const load = (async ({ parent, params }) => {
  const { actor } = await parent();

  return {
    application: requireOjt(
      await getCompanyApplication({ actor, applicationId: params.id })
    ),
  };
}) satisfies PageServerLoad;

export const actions = {
  interview: async ({ locals, params, request }) => {
    const actor = await actorForRequest(locals.session, "employer");
    const body = await request.formData();
    const scheduledAt = String(body.get("scheduledAt") ?? "");
    const rawMode = String(body.get("mode") ?? "onsite");
    const mode =
      rawMode === "phone" ||
      rawMode === "video" ||
      rawMode === "hybrid" ||
      rawMode === "remote"
        ? rawMode
        : "onsite";
    const location = String(body.get("location") ?? "").trim();

    if (scheduledAt.length === 0) {
      return fail(400, { message: "Pick the interview time." });
    }

    const result = await scheduleInterview({
      actor,
      applicationId: params.id,
      location,
      mode,
      scheduledAt,
    });

    if (!result.ok) {
      return fail(ojtFailureStatus(result.failure), {
        message: result.failure.message,
      });
    }

    return { notice: "The interview is on record. The student sees the time." };
  },
  offer: async ({ locals, params, request }) => {
    const actor = await actorForRequest(locals.session, "employer");
    const body = await request.formData();
    const responseDeadline = String(body.get("responseDeadline") ?? "");

    if (responseDeadline.length === 0) {
      return fail(400, { message: "Pick the answer deadline." });
    }

    const result = await sendOffer({
      actor,
      applicationId: params.id,
      responseDeadline,
    });

    if (!result.ok) {
      return fail(ojtFailureStatus(result.failure), {
        message: result.failure.message,
      });
    }

    return {
      notice:
        "The offer is open. Acceptance is not clearance to start. The adviser checks the folder.",
    };
  },
  reject: async ({ locals, params, request }) => {
    const actor = await actorForRequest(locals.session, "employer");
    const body = await request.formData();
    const reason = String(body.get("reason") ?? "").trim();

    if (reason.length < 5) {
      return fail(400, {
        message: "Give the student a reason in 5 characters or more.",
      });
    }

    const result = await rejectCompanyApplication({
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
      notice: "The application is closed. The student reads the reason.",
    };
  },
  withdrawOffer: async ({ locals, params, request }) => {
    const actor = await actorForRequest(locals.session, "employer");
    const body = await request.formData();
    const reason = String(body.get("reason") ?? "").trim();

    if (reason.length < 5) {
      return fail(400, {
        message: "State the reason in 5 characters or more.",
      });
    }

    const result = await withdrawCompanyOffer({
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
        "The offer is withdrawn. The application returns to the shortlist.",
    };
  },
} satisfies Actions;
