import { error, fail } from "@sveltejs/kit";
import { z } from "zod";

import {
  checkClearanceDecision,
  clearanceDecisionNotice,
  missingRevisionMessage,
} from "#lib/ojt/clearance-decision.js";
import { manilaDateToIso } from "#lib/ojt/manila.js";
import { reviewBackLink } from "#lib/ojt/review-queue.js";
import {
  decideClearance,
  getAdviserClearance,
  ojtFailureStatus,
} from "#lib/server/ojt/gateway.server.js";
import { adviserActor } from "@/routes/(adviser)/adviser/adviser-request.server.js";

import type { Actions, PageServerLoad } from "./$types";

const failureSchema = z.object({
  code: z.enum([
    "UNAVAILABLE",
    "VALIDATION",
    "UNAUTHORIZED",
    "FORBIDDEN",
    "NOT_FOUND",
    "CONFLICT",
    "DATABASE",
    "INTERNAL",
  ]),
  message: z.string(),
});

const internalFailure = {
  code: "INTERNAL",
  message: "The request failed. Try again.",
} as const;

const failureOf = (result: { ok: boolean }) => {
  const parsed = failureSchema.safeParse(
    "failure" in result ? result.failure : undefined
  );

  return parsed.success ? parsed.data : internalFailure;
};

const fieldValue = <T extends object, K extends keyof T>(value: T, key: K) =>
  value[key];

export const load = (async ({ depends, parent, params, url }) => {
  depends("app:adviser");
  const { actor } = await parent();

  const back = reviewBackLink(url.searchParams.get("from"), {
    href: "/adviser/placements",
    label: "Back to the students",
  });

  const clearance = await getAdviserClearance({
    actor,
    clearanceId: params.id,
  });

  const failure = failureOf(clearance);

  const folder =
    clearance.ok && "value" in clearance
      ? clearance.value
      : error(ojtFailureStatus(failure), failure.message);

  return {
    back,
    folder,
    scope: {
      assignmentId: actor.assignmentId,
      role: actor.role,
      userId: actor.userId,
    },
  };
}) satisfies PageServerLoad;

export const actions = {
  decide: async ({ locals, params, request }) => {
    const actor = await adviserActor(locals);
    const body = await request.formData();
    const assignment = body.get("assignment");

    if (assignment !== null && assignment !== actor.assignmentId) {
      return fail(403, {
        message: "The active role changed. Reopen the folder.",
      });
    }

    const check = checkClearanceDecision({
      decision: body.get("decision"),
      endsAt: body.get("endsAt"),
      expectedRevision: body.get("expectedRevision"),
      reason: body.get("reason"),
      startsAt: body.get("startsAt"),
      supervisorName: body.get("supervisorName"),
    });

    if (!check.ok) {
      const { fieldErrors } = check;
      const revisionMessage = fieldValue(fieldErrors, "expectedRevision");

      return fail(400, {
        fieldErrors,

        message:
          revisionMessage ??
          "Check the marked fields. The folder keeps its state.",
        values: check.values,
      });
    }

    const expectedRevision = fieldValue(check.values, "expectedRevision");

    if (expectedRevision === null) {
      return fail(400, {
        fieldErrors: { expectedRevision: missingRevisionMessage },
        message: missingRevisionMessage,
        values: check.values,
      });
    }

    const result = await decideClearance({
      actor,
      clearanceId: params.id,
      decision: check.values.decision,
      endsAt: manilaDateToIso(check.values.endsAt),
      expectedRevision,
      reason: check.values.reason,
      startsAt: manilaDateToIso(check.values.startsAt),
      supervisorName: check.values.supervisorName,
    });

    if (!result.ok) {
      const failure = failureOf(result);

      return fail(ojtFailureStatus(failure), {
        fieldErrors: {},
        message: failure.message,
        values: check.values,
      });
    }

    return {
      changed: true,
      notice: clearanceDecisionNotice(check.values.decision),
    };
  },
} satisfies Actions;
