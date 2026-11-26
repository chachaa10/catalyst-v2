import { fail } from "@sveltejs/kit";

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

const readDecision = (raw: string): "approved" | "rejected" | "returned" => {
  if (raw === "rejected" || raw === "returned") {
    return raw;
  }
  return "approved";
};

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
  conflict: async ({ locals, params, request }) => {
    const actor = await actorForRequest(locals.session, "auditor");
    const body = await request.formData();
    const reason = String(body.get("reason") ?? "").trim();

    if (reason.length < 5) {
      return fail(400, {
        message: "State the conflict in 5 characters or more.",
      });
    }

    const result = await declareConflict({
      actor,
      caseId: params.id,
      reason,
    });

    if (!result.ok) {
      return fail(ojtFailureStatus(result.failure), {
        message: result.failure.message,
      });
    }

    return {
      notice:
        "The request is back in the queue. You cannot claim it again. The Admin can reassign it.",
    };
  },
  decide: async ({ locals, params, request }) => {
    const actor = await actorForRequest(locals.session, "auditor");
    const body = await request.formData();
    const decision = readDecision(String(body.get("decision") ?? ""));
    const reason = String(body.get("reason") ?? "").trim();

    if (decision !== "approved" && reason.length < 10) {
      return fail(400, {
        message: "Name the item to correct in 10 characters or more.",
      });
    }

    const result = await decideReviewRequest({
      actor,
      caseId: params.id,
      decision,
      reason,
    });

    if (!result.ok) {
      return fail(ojtFailureStatus(result.failure), {
        message: result.failure.message,
      });
    }

    return { notice: decisionNotice(decision) };
  },
} satisfies Actions;
