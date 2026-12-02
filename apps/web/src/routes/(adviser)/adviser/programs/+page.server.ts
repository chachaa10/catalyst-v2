import { fail } from "@sveltejs/kit";

import {
  listAdviserPrograms,
  ojtFailureStatus,
  setProgramHoursTarget,
} from "#lib/server/ojt/gateway.server.js";

import { adviserActor } from "../adviser-request.server.js";
import { fieldErrorsOf, programTargetSchema } from "../adviser-schemas.js";
import type { Actions, PageServerLoad } from "./$types";

/** An adviser assigned to the program sets the school hours target. */
export const load = (async ({ depends, parent }) => {
  depends("app:adviser");
  const { actor } = await parent();

  return {
    programs: await listAdviserPrograms({ actor }),
    scope: {
      assignmentId: actor.assignmentId,
      role: actor.role,
      userId: actor.userId,
    },
  };
}) satisfies PageServerLoad;

export const actions = {
  save: async ({ locals, request }) => {
    const actor = await adviserActor(locals);
    const body = await request.formData();
    const assignment = body.get("assignment");
    if (assignment !== null && assignment !== actor.assignmentId) {
      return fail(403, {
        message: "The active role changed. Reopen Programs.",
      });
    }
    const programId = String(body.get("programId") ?? "");
    const values = {
      assignment: String(assignment ?? ""),
      hours: String(body.get("hours") ?? ""),
      programId,
    };
    const parsed = programTargetSchema.safeParse(values);
    if (!parsed.success) {
      return fail(400, {
        fieldErrors: fieldErrorsOf(parsed),
        message: parsed.error.issues[0]?.message ?? "Check the target hours.",
      });
    }
    const minutes = Number(parsed.data.hours) * 60;

    // An identical target is a no-op. The screen keeps its confirmed value and
    // no query refetches. The use case still owns the write when it changes.
    const current = await listAdviserPrograms({ actor });
    const row = current.ok
      ? current.value.find((program) => program.id === programId)
      : undefined;
    if (row?.targetMinutes === minutes) {
      return {
        changed: false,
        notice:
          "The target is saved for the program. The change applies to the students who did not complete OJT.",
      };
    }

    const result = await setProgramHoursTarget({
      actor,
      minutes,
      programId,
    });

    if (!result.ok) {
      return fail(ojtFailureStatus(result.failure), {
        message: result.failure.message,
      });
    }

    return {
      changed: true,
      notice:
        "The target is saved for the program. The change applies to the students who did not complete OJT.",
    };
  },
} satisfies Actions;
