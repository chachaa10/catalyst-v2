import {
  listOwnDataRequests,
  submitDataRequest,
} from "@catalyst-v2/core/reporting";
import { error, fail } from "@sveltejs/kit";

import { actorForRequest } from "#lib/server/ojt/actor.server.js";
import {
  ojtFailureStatus,
  requireOjt,
  runOjt,
} from "#lib/server/ojt/gateway.server.js";

import type { Actions, PageServerLoad } from "./$types";
import type { RequestFailure, RequestOutcome } from "./request-data.js";
import { dataRequestSchema } from "./schema.js";

/**
 * The student reads the own data requests. This uses the reporting module
 * that already exists, so the screen works before the OJT lanes are wired.
 */
export const load = (async ({ parent }) => {
  const { actor } = await parent();

  const requests = requireOjt(
    await runOjt(listOwnDataRequests({ actor, now: new Date() }))
  );

  return {
    requests,
    scope: {
      assignmentId: actor.assignmentId,
      role: actor.role,
      userId: actor.userId,
    },
  };
}) satisfies PageServerLoad;

export const actions = {
  submit: async ({ locals, request }) => {
    const actor = await actorForRequest(locals.session, "student");
    const body = await request.formData();
    if (body.get("assignment") !== actor.assignmentId) {
      error(403, "The active role changed. Reopen Data requests.");
    }
    const values = {
      details: String(body.get("details") ?? ""),
      type: String(body.get("type") ?? ""),
    };
    const parsed = dataRequestSchema.safeParse(values);
    if (!parsed.success) {
      return fail(400, {
        error: "Check the request and try again.",
        errors: parsed.error.flatten().fieldErrors,
        values,
      } satisfies RequestFailure);
    }

    const result = await runOjt(
      submitDataRequest({
        actor,
        details: parsed.data.details,
        now: new Date(),
        type: parsed.data.type,
      })
    );
    if (!result.ok) {
      return fail(ojtFailureStatus(result.failure), {
        error: result.failure.message,
        values,
      } satisfies RequestFailure);
    }

    const row = result.value;
    const outcome: RequestOutcome = {
      status: "changed",
      request: {
        actionTaken: row.actionTaken ?? null,
        createdAt: String(row.createdAt),
        details: row.details,
        id: row.id,
        status: row.status,
        type: row.type,
      },
    };
    return { outcome };
  },
} satisfies Actions;
