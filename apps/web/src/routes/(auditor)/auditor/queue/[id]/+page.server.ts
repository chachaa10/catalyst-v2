import { fail, redirect } from "@sveltejs/kit";

import { checkReviewDecision } from "#lib/ojt/review-decision.js";
import { actorForRequest } from "#lib/server/ojt/actor.server.js";
import {
  claimReviewRequest,
  decideReviewRequest,
  declareConflict,
  getReviewRequest,
  ojtFailureStatus,
  requireOjt,
} from "#lib/server/ojt/gateway.server.js";

import type { Actions, PageServerLoad } from "./$types";

/** AUD-WF-001 and AUD-WF-002. Only the assigned auditor decides. */
export const load = (async ({ parent, params }) => {
  const { actor } = await parent();

  return {
    request: requireOjt(await getReviewRequest({ actor, caseId: params.id })),
  };
}) satisfies PageServerLoad;

const decisionNotice = (decision: "approved" | "rejected" | "returned") => {
  if (decision === "approved") {
    return "The request is approved. Recruitment still needs both checks to pass.";
  }
  if (decision === "returned") {
    return "The request is back with the employer with your reason.";
  }
  return "The request is rejected. The employer reads the reason.";
};

export const actions = {
  claim: async ({ locals, params }) => {
    const actor = await actorForRequest(locals.session, "auditor");
    const result = await claimReviewRequest({ actor, caseId: params.id });

    if (!result.ok) {
      return fail(ojtFailureStatus(result.failure), {
        message: result.failure.message,
      });
    }

    return { notice: "You hold the request. Only you can decide it now." };
  },
  conflict: async ({ locals, params }) => {
    const actor = await actorForRequest(locals.session, "auditor");
    const result = await declareConflict({ actor, caseId: params.id });

    if (!result.ok) {
      return fail(ojtFailureStatus(result.failure), {
        message: result.failure.message,
      });
    }

    redirect(303, "/auditor/queue?conflict=1");
  },
  decide: async ({ locals, params, request }) => {
    const actor = await actorForRequest(locals.session, "auditor");
    const body = await request.formData();
    const check = checkReviewDecision({
      answer: body.get("decision"),
      expectedRevision: body.get("expectedRevision"),
      reason: body.get("reason"),
    });

    if (!check.ok || check.values.expectedRevision === null) {
      return fail(400, {
        message: check.message ?? "Choose a review decision.",
      });
    }

    const { answer } = check.values;
    const result = await decideReviewRequest({
      actor,
      caseId: params.id,
      decision: answer,
      expectedRevision: check.values.expectedRevision,
      reason: check.values.reason,
    });

    if (!result.ok) {
      return fail(ojtFailureStatus(result.failure), {
        message: result.failure.message,
      });
    }

    return { notice: decisionNotice(answer) };
  },
} satisfies Actions;
