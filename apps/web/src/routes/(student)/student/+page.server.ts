import { fail } from "@sveltejs/kit";
import { z } from "zod";

import { withoutBracketHint } from "#lib/feedback/action-toast.ts";
import { actorForRequest } from "#lib/server/ojt/actor.server.js";
import { markOwnNoticesRead } from "#lib/server/ojt/notices.server.js";
import { ojtFailureStatus } from "#lib/server/ojt/result.server.js";
import type { OjtFailure } from "#lib/server/ojt/result.server.js";

import type { Actions, PageServerLoad } from "./$types";
import { loadStudentHome } from "./home.server.js";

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

const fallbackFailure = {
  code: "INTERNAL",
  message: "The request failed. Try again.",
} satisfies OjtFailure;

export const load = (async ({ parent }) => {
  const { actor } = await parent();
  const home = await loadStudentHome(actor);

  return {
    ...home,
    scope: {
      assignmentId: actor.assignmentId,
      role: actor.role,
      userId: actor.userId,
    },
  };
}) satisfies PageServerLoad;

export const actions = {
  markRead: async ({ locals }) => {
    const actor = await actorForRequest(locals.session, "student");
    const result = await markOwnNoticesRead({ actor });

    if (!result.ok) {
      const parsedFailure = ojtFailureSchema.safeParse(
        "failure" in result ? result.failure : undefined
      );

      const failure = parsedFailure.success
        ? parsedFailure.data
        : fallbackFailure;

      return fail(ojtFailureStatus(failure), {
        message: failure.message,
      });
    }

    if (result.value.marked === 0) {
      return {
        notice: withoutBracketHint("No unread notices. Nothing changed."),
        unchanged: true,
      };
    }

    return { notice: withoutBracketHint("The notices are marked as read.") };
  },
} satisfies Actions;
