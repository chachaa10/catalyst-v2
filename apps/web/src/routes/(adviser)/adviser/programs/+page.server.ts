import { fail } from "@sveltejs/kit";

import { actorForRequest } from "#lib/server/ojt/actor.server.js";
import {
  listAdviserPrograms,
  ojtFailureStatus,
  setProgramHoursTarget,
} from "#lib/server/ojt/gateway.server.js";

import type { Actions, PageServerLoad } from "./$types";

/** An adviser assigned to the program sets the school hours target. */
export const load = (async ({ parent }) => {
  const { actor } = await parent();

  return { programs: await listAdviserPrograms({ actor }) };
}) satisfies PageServerLoad;

export const actions = {
  save: async ({ locals, request }) => {
    const actor = await actorForRequest(locals.session, "adviser");
    const body = await request.formData();
    const programId = String(body.get("programId") ?? "");
    const hours = Math.trunc(Number(body.get("hours") ?? ""));

    if (!Number.isFinite(hours) || hours <= 0 || hours > 2000) {
      return fail(400, {
        message: "Enter the target in whole hours between 1 and 2000.",
      });
    }

    const result = await setProgramHoursTarget({
      actor,
      minutes: hours * 60,
      programId,
    });

    if (!result.ok) {
      return fail(ojtFailureStatus(result.failure), {
        message: result.failure.message,
      });
    }

    return {
      notice:
        "The target is saved for the program. The change applies to the students who did not complete OJT.",
    };
  },
} satisfies Actions;
