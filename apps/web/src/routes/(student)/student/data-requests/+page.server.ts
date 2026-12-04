import {
  listOwnDataRequests,
  submitDataRequest,
} from "@catalyst-v2/core/reporting";
import { error, fail } from "@sveltejs/kit";
import { Schema } from "effect";
import type { z } from "zod";

import { actorForRequest } from "#lib/server/ojt/actor.server.js";
import {
  ojtFailureStatus,
  requireOjt,
  runOjt,
} from "#lib/server/ojt/gateway.server.js";

import type { Actions, PageServerLoad } from "./$types";
import type { RequestFailure, RequestOutcome } from "./request-data.js";
import { dataRequestSchema } from "./schema.js";

const isText = (value: unknown): value is string =>
  Schema.is(Schema.String)(value);

const field = (body: FormData, name: string) => {
  const value = body.get(name);

  return isText(value) ? value : "";
};

const fieldErrorsOf = (validation: z.ZodError) => {
  const errors = new Map<string, string[]>();

  for (const issue of validation.issues) {
    const [key] = issue.path;

    if (!isText(key)) {
      continue;
    }

    const messages = errors.get(key) ?? [];
    messages.push(issue.message);
    errors.set(key, messages);
  }

  return Object.fromEntries(errors) satisfies Record<string, string[]>;
};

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
      details: field(body, "details"),
      type: field(body, "type"),
    };

    const parsed = dataRequestSchema.safeParse(values);

    if (!parsed.success) {
      return fail(400, {
        error: "Check the request and try again.",
        errors: fieldErrorsOf(parsed.error),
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
        createdAt: row.createdAt,
        details: row.details,
        id: row.id,
        status: row.status,
        type: row.type,
      },
    };

    return { outcome };
  },
} satisfies Actions;
