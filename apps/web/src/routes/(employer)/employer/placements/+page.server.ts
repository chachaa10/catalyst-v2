import { fail } from "@sveltejs/kit";

import { actorForRequest } from "#lib/server/ojt/actor.server.js";
import {
  listCompanyPlacements,
  noteSupervisorEvaluation,
  ojtFailureStatus,
  savePlacementSupervisor,
} from "#lib/server/ojt/gateway.server.js";

import type { Actions, PageServerLoad } from "./$types";

/** EMP-WF-004. The supervisor signs on paper. The adviser records the hours. */
export const load = (async ({ parent }) => {
  const { actor } = await parent();

  return { placements: await listCompanyPlacements({ actor }) };
}) satisfies PageServerLoad;

export const actions = {
  evaluation: async ({ locals, request }) => {
    const actor = await actorForRequest(locals.session, "employer");
    const body = await request.formData();
    const placementId = String(body.get("placementId") ?? "");
    const note = String(body.get("note") ?? "").trim();

    if (note.length < 10) {
      return fail(400, {
        message: "Describe the evaluation in 10 characters or more.",
      });
    }

    const result = await noteSupervisorEvaluation({
      actor,
      note,
      placementId,
    });

    if (!result.ok) {
      return fail(ojtFailureStatus(result.failure), {
        message: result.failure.message,
      });
    }

    return {
      notice: "The note is on record. The adviser signs the PEF first.",
    };
  },
  supervisor: async ({ locals, request }) => {
    const actor = await actorForRequest(locals.session, "employer");
    const body = await request.formData();
    const placementId = String(body.get("placementId") ?? "");
    const supervisorName = String(body.get("supervisorName") ?? "").trim();
    const supervisorContact = String(
      body.get("supervisorContact") ?? ""
    ).trim();

    if (supervisorName.length < 2) {
      return fail(400, { message: "Add the supervisor name." });
    }

    const result = await savePlacementSupervisor({
      actor,
      placementId,
      supervisorContact,
      supervisorName,
    });

    if (!result.ok) {
      return fail(ojtFailureStatus(result.failure), {
        message: result.failure.message,
      });
    }

    return {
      notice:
        "The supervisor is on record. That person does not need a Catalyst account.",
    };
  },
} satisfies Actions;
