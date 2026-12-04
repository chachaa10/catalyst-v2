import { z } from "zod";

import { actorForRequest } from "#lib/server/ojt/actor.server.js";
import {
  getOwnHours,
  listOwnWarWeeks,
} from "#lib/server/ojt/gateway.server.js";

import type { RequestHandler } from "./$types";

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

const isSuccess = <T>(result: {
  ok: boolean;
  value?: T;
}): result is { ok: true; value: T } =>
  result.ok && "value" in result && result.value !== undefined;

const failureOf = (result: { ok: boolean; failure?: unknown }) => {
  if (result.ok) {
    return null;
  }

  const parsed = failureSchema.safeParse(result.failure);

  return parsed.success ? parsed.data : internalFailure;
};

export const GET: RequestHandler = async ({ locals, url }) => {
  const actor = await actorForRequest(locals.session, "student");

  if (actor.assignmentId !== url.searchParams.get("assignment")) {
    return new Response("The active role changed. Reopen the weeks.", {
      status: 403,
    });
  }

  const [hours, weeks] = await Promise.all([
    getOwnHours({ actor }),
    listOwnWarWeeks({ actor }),
  ]);

  const hoursFailure = failureOf(hours);
  const weeksFailure = failureOf(weeks);

  return Response.json(
    {
      hours: isSuccess(hours)
        ? { ok: true, value: hours.value }
        : { failure: hoursFailure ?? internalFailure, ok: false },
      weeks: isSuccess(weeks)
        ? { ok: true, value: weeks.value }
        : { failure: weeksFailure ?? internalFailure, ok: false },
    },
    { headers: { "cache-control": "private, no-store" } }
  );
};
