import { fail } from "@sveltejs/kit";
import { z } from "zod";

import {
  markOwnNoticesRead,
  readOwnNoticeCounts,
} from "#lib/server/ojt/notices.server.js";
import type { OjtFailure } from "#lib/server/ojt/result.server.js";
import { ojtFailureStatus } from "#lib/server/ojt/result.server.js";

import type { Actions, PageServerLoad } from "./$types";
import {
  employerActor,
  guardCompany,
  outcome,
} from "./employer-action.server.js";
import { readDashboard } from "./employer-reads.server.js";
import { employerScopeOf } from "./employer-scope.js";

const fallbackFailure = {
  code: "INTERNAL",
  message: "The request failed. Try again.",
} satisfies OjtFailure;

const ojtFailureSchema = z.object({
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

const failureOf = (result: { ok: boolean }) => {
  const parsed = ojtFailureSchema.safeParse(
    "failure" in result ? result.failure : undefined
  );

  return parsed.success ? parsed.data : fallbackFailure;
};

export const load = (async ({ parent }) => {
  const { actor } = await parent();

  return { ...(await readDashboard(actor)), scope: employerScopeOf(actor) };
}) satisfies PageServerLoad;

export const actions = {
  markRead: async ({ locals, request }) => {
    const actor = await employerActor(locals);
    const body = await request.formData();
    guardCompany(actor, body);

    const before = await readOwnNoticeCounts({ actor });

    if (before.ok && before.value.unread === 0) {
      return outcome(false, { message: "The notices are already read." });
    }

    const result = await markOwnNoticesRead({ actor });

    if (!result.ok) {
      const failure = failureOf(result);

      return fail(ojtFailureStatus(failure), { error: failure.message });
    }

    return outcome(result.value.marked > 0, {
      message: "The notices are marked as read.",
    });
  },
} satisfies Actions;
