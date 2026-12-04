import { error, fail, redirect } from "@sveltejs/kit";
import { z } from "zod";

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
import type { ReviewOutcome, ReviewScope } from "./review.js";
import { isUnchangedMessage } from "./review.js";
import type { DecideValues, ReviewFieldErrors } from "./schema.js";
import { claimSchema, conflictSchema, decideSchema } from "./schema.js";

export const load = (async ({ parent, params }) => {
  const { actor, user } = await parent();

  const scope: ReviewScope = {
    assignmentId: actor.assignmentId,
    role: actor.role,
    userId: actor.userId,
    userName: user?.name ?? "You",
  };

  return {
    request: requireOjt(await getReviewRequest({ actor, caseId: params.id })),
    scope,
  };
}) satisfies PageServerLoad;

const field = (form: FormData, name: string) => {
  const value = z.string().safeParse(form.get(name));

  return value.success ? value.data : "";
};

const isDecision = (value: string): value is DecideValues["decision"] =>
  value === "approved" || value === "rejected" || value === "returned";

const boundOf = (form: FormData) => ({
  assignment: field(form, "assignment"),
  requestId: field(form, "requestId"),
});

const checkBound = (
  bound: { assignment: string; requestId: string },
  assignmentId: string,
  caseId: string
) => {
  if (bound.assignment !== assignmentId || bound.requestId !== caseId) {
    error(403, "The active role or request changed. Reopen the request.");
  }
};

const fieldErrorsOf = (result: z.ZodError) =>
  z.flattenError(result).fieldErrors;

const firstMessage = (errors: ReviewFieldErrors) =>
  Object.values(errors).flat().find(Boolean) ?? "Check the review decision.";

const decisionNotice = (answer: DecideValues["decision"]) => {
  if (answer === "approved") {
    return "The request is approved. Recruitment still needs both checks to pass.";
  }

  if (answer === "returned") {
    return "The request is back with the employer with your reason.";
  }

  return "The request is rejected. The employer reads the reason.";
};

const unchanged = (message: string) =>
  ({
    message,
    status: "unchanged",
  }) satisfies ReviewOutcome;

const claimNotice = "You hold the request. Only you can decide it now.";

export const actions = {
  claim: async ({ locals, params, request }) => {
    const actor = await actorForRequest(locals.session, "auditor");
    const body = await request.formData();
    const bound = boundOf(body);
    checkBound(bound, actor.assignmentId, params.id);
    const parsed = claimSchema.safeParse(bound);

    if (!parsed.success) {
      return fail(400, { code: "VALIDATION", message: "Reopen the request." });
    }

    const result = await claimReviewRequest({ actor, caseId: params.id });

    if (!result.ok) {
      if (isUnchangedMessage(result.failure.message)) {
        return fail(409, {
          code: result.failure.code,
          message: result.failure.message,
          outcome: unchanged(result.failure.message),
        });
      }

      return fail(ojtFailureStatus(result.failure), {
        code: result.failure.code,
        message: result.failure.message,
      });
    }

    return {
      notice: claimNotice,
      outcome: {
        action: "claim",
        notice: claimNotice,
        status: "changed",
      } satisfies ReviewOutcome,
    };
  },

  conflict: async ({ locals, params, request }) => {
    const actor = await actorForRequest(locals.session, "auditor");
    const body = await request.formData();
    const bound = boundOf(body);
    checkBound(bound, actor.assignmentId, params.id);
    const parsed = conflictSchema.safeParse(bound);

    if (!parsed.success) {
      return fail(400, { code: "VALIDATION", message: "Reopen the request." });
    }

    const result = await declareConflict({ actor, caseId: params.id });

    if (!result.ok) {
      return fail(ojtFailureStatus(result.failure), {
        code: result.failure.code,
        message: result.failure.message,
      });
    }

    return redirect(303, "/auditor/queue?conflict=1");
  },

  decide: async ({ locals, params, request }) => {
    const actor = await actorForRequest(locals.session, "auditor");
    const body = await request.formData();
    const decision = field(body, "decision");

    if (!isDecision(decision)) {
      return fail(400, {
        code: "VALIDATION",
        message: "Choose a review decision.",
      });
    }

    const values: DecideValues = {
      ...boundOf(body),
      decision,
      expectedRevision: field(body, "expectedRevision"),
      reason: field(body, "reason"),
    };

    checkBound(values, actor.assignmentId, params.id);
    const parsed = decideSchema.safeParse(values);

    if (!parsed.success) {
      const errors = fieldErrorsOf(parsed.error);

      return fail(400, {
        code: "VALIDATION",
        fieldErrors: errors,
        message: firstMessage(errors),
        values,
      });
    }

    const result = await decideReviewRequest({
      actor,
      caseId: params.id,
      decision: parsed.data.decision,
      expectedRevision: Number(parsed.data.expectedRevision),
      reason: parsed.data.reason,
    });

    if (!result.ok) {
      if (isUnchangedMessage(result.failure.message)) {
        return fail(409, {
          code: result.failure.code,
          message: result.failure.message,
          outcome: unchanged(result.failure.message),
        });
      }

      return fail(ojtFailureStatus(result.failure), {
        code: result.failure.code,
        message: result.failure.message,
      });
    }

    const notice = decisionNotice(parsed.data.decision);

    return {
      notice,
      outcome: {
        action: "decide",
        decision: parsed.data.decision,
        notice,
        reason: parsed.data.reason,
        status: "changed",
      } satisfies ReviewOutcome,
    };
  },
} satisfies Actions;
