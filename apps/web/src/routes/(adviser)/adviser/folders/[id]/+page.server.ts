import { fail } from "@sveltejs/kit";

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
  requireOjt,
} from "#lib/server/ojt/gateway.server.js";

import { adviserActor } from "../../adviser-request.server.js";
import type { Actions, PageServerLoad } from "./$types";

/** ADV-WF-004. The adviser alone clears the student to start. */
export const load = (async ({ depends, parent, params, url }) => {
  depends("app:adviser");
  const { actor } = await parent();

  return {
    // A case opened from the review queue returns to the same filter and row.
    back: reviewBackLink(url.searchParams.get("from"), {
      href: "/adviser/placements",
      label: "Back to the students",
    }),
    folder: requireOjt(
      await getAdviserClearance({ actor, clearanceId: params.id })
    ),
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
      return fail(400, {
        fieldErrors,
        // A decision without a copy names the reload, not a field.
        message:
          fieldErrors.expectedRevision ??
          "Check the marked fields. The folder keeps its state.",
        values: check.values,
      });
    }

    // The copy check above already refuses a missing revision. This guard keeps
    // the type honest, and it never sends a decision without a copy.
    const { expectedRevision } = check.values;
    if (expectedRevision === null) {
      return fail(400, {
        fieldErrors: { expectedRevision: missingRevisionMessage },
        message: missingRevisionMessage,
        values: check.values,
      });
    }

    // The revision comes from the screen. A newer copy refuses the decision.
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
      return fail(ojtFailureStatus(result.failure), {
        fieldErrors: {},
        message: result.failure.message,
        values: check.values,
      });
    }

    return {
      changed: true,
      notice: clearanceDecisionNotice(check.values.decision),
    };
  },
} satisfies Actions;
