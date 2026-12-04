import { fail } from "@sveltejs/kit";

import {
  listAdviserPrograms,
  ojtFailureStatus,
  setProgramHoursTarget,
} from "#lib/server/ojt/gateway.server.js";
import type { OjtFailure } from "#lib/server/ojt/gateway.server.js";
import { adviserActor } from "@/routes/(adviser)/adviser/adviser-request.server.js";
import {
  fieldErrorsOf,
  programTargetSchema,
} from "@/routes/(adviser)/adviser/adviser-schemas.js";

import type { Actions, PageServerLoad } from "./$types";

const isTextField = (value: unknown): value is string =>
  typeof value === "string";

const failureOf = <T>(value: T): value is T & { failure: OjtFailure } =>
  typeof value === "object" &&
  value !== null &&
  "ok" in value &&
  value.ok === false;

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

    const rawProgramId = body.get("programId");
    const hours = body.get("hours");
    const programId = isTextField(rawProgramId) ? rawProgramId : "";

    const values = {
      assignment: isTextField(assignment) ? assignment : "",
      hours: isTextField(hours) ? hours : "",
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
      const fallback = {
        code: "INTERNAL",
        message: "The request failed. Try again.",
      } satisfies OjtFailure;

      const failure = failureOf(result) ? result.failure : fallback;

      return fail(ojtFailureStatus(failure), { message: failure.message });
    }

    return {
      changed: true,
      notice:
        "The target is saved for the program. The change applies to the students who did not complete OJT.",
    };
  },
} satisfies Actions;
