import { fail } from "@sveltejs/kit";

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
    const decision =
      body.get("decision") === "returned" ? "returned" : "cleared";
    const reason = String(body.get("reason") ?? "").trim();
    const startsAt = manilaDateToIso(String(body.get("startsAt") ?? ""));
    const endsAt = manilaDateToIso(String(body.get("endsAt") ?? ""));
    const supervisorName = String(body.get("supervisorName") ?? "").trim();

    if (decision === "returned" && reason.length < 10) {
      return fail(400, {
        message: "Name the item to correct in 10 characters or more.",
      });
    }

    if (decision === "cleared") {
      if (!startsAt || !endsAt) {
        return fail(400, {
          message: "Enter the OJT start date and the end date.",
        });
      }
      if (supervisorName.length < 2) {
        return fail(400, { message: "Enter the company supervisor name." });
      }
    }

    const result = await decideClearance({
      actor,
      clearanceId: params.id,
      decision,
      endsAt,
      reason,
      startsAt,
      supervisorName,
    });

    if (!result.ok) {
      return fail(ojtFailureStatus(result.failure), {
        message: result.failure.message,
      });
    }

    return {
      notice:
        decision === "cleared"
          ? "The student is cleared to start. An accepted offer alone never starts OJT."
          : "The folder is back with the student. OJT cannot start before clearance.",
    };
  },
} satisfies Actions;
