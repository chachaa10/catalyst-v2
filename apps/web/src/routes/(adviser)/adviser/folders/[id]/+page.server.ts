import { fail } from "@sveltejs/kit";

import {
  checkClearanceDecision,
  clearanceDecisionNotice,
  expectedRevisionOf,
} from "#lib/ojt/clearance-decision.js";
import { manilaDateToIso } from "#lib/ojt/manila.js";
import { actorForRequest } from "#lib/server/ojt/actor.server.js";
import {
  decideClearance,
  getAdviserClearance,
  ojtFailureStatus,
  requireOjt,
} from "#lib/server/ojt/gateway.server.js";

import type { Actions, PageServerLoad } from "./$types";

/** ADV-WF-004. The adviser alone clears the student to start. */
export const load = (async ({ parent, params }) => {
  const { actor } = await parent();

  return {
    folder: requireOjt(
      await getAdviserClearance({ actor, clearanceId: params.id })
    ),
  };
}) satisfies PageServerLoad;

export const actions = {
  decide: async ({ locals, params, request }) => {
    const actor = await actorForRequest(locals.session, "adviser");
    const body = await request.formData();
    const check = checkClearanceDecision({
      decision: body.get("decision"),
      endsAt: body.get("endsAt"),
      reason: body.get("reason"),
      startsAt: body.get("startsAt"),
      supervisorName: body.get("supervisorName"),
    });

    if (!check.ok) {
      return fail(400, {
        fieldErrors: check.fieldErrors,
        message: "Check the marked fields. The folder keeps its state.",
        values: check.values,
      });
    }

    // The revision comes from the screen. A newer copy refuses the decision.
    const result = await decideClearance({
      actor,
      clearanceId: params.id,
      decision: check.values.decision,
      endsAt: manilaDateToIso(check.values.endsAt),
      expectedRevision: expectedRevisionOf(body.get("expectedRevision")),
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

    return { notice: clearanceDecisionNotice(check.values.decision) };
  },
} satisfies Actions;
