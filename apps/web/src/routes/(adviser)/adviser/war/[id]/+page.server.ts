import { fail } from "@sveltejs/kit";

import { reviewBackLink } from "#lib/ojt/review-queue.js";
import {
  getAdviserWar,
  ojtFailureStatus,
  recordWarHours,
  requireOjt,
  returnWar,
} from "#lib/server/ojt/gateway.server.js";

import { adviserActor } from "../../adviser-request.server.js";
import type { Actions, PageServerLoad } from "./$types";

/** ADV-WF-001. The adviser records the total that the signed copy shows. */
export const load = (async ({ depends, parent, params, url }) => {
  depends("app:adviser");
  const { actor } = await parent();

  return {
    // A case opened from the review queue returns to the same filter and row.
    back: reviewBackLink(url.searchParams.get("from"), {
      href: "/adviser/war",
      label: "Back to the queue",
    }),
    scope: {
      assignmentId: actor.assignmentId,
      role: actor.role,
      userId: actor.userId,
    },
    week: requireOjt(await getAdviserWar({ actor, submissionId: params.id })),
  };
}) satisfies PageServerLoad;

const scopeOf = async (
  locals: Parameters<typeof adviserActor>[0],
  request: Request
) => {
  const actor = await adviserActor(locals);
  const body = await request.formData();
  const assignment = body.get("assignment");
  if (assignment !== null && assignment !== actor.assignmentId) {
    return { error: "The active role changed. Reopen the report." } as const;
  }
  return { actor, body } as const;
};

export const actions = {
  recordHours: async ({ locals, params, request }) => {
    const scoped = await scopeOf(locals, request);
    if ("error" in scoped) {
      return fail(403, { message: scoped.error });
    }
    const hours = Math.trunc(Number(scoped.body.get("hours") ?? "0"));
    const minutes = Math.trunc(Number(scoped.body.get("minutes") ?? "0"));

    if (
      !Number.isFinite(hours) ||
      !Number.isFinite(minutes) ||
      hours < 0 ||
      minutes < 0 ||
      minutes > 59 ||
      hours * 60 + minutes === 0
    ) {
      return fail(400, {
        message:
          "Enter the total hours and minutes that the signed report shows.",
      });
    }

    const result = await recordWarHours({
      actor: scoped.actor,
      minutes: hours * 60 + minutes,
      submissionId: params.id,
    });

    if (!result.ok) {
      return fail(ojtFailureStatus(result.failure), {
        message: result.failure.message,
      });
    }

    return {
      changed: true,
      notice: `Hours recorded: ${hours} h ${minutes} min. The student sees the new total.`,
    };
  },
  returnForCorrection: async ({ locals, params, request }) => {
    const scoped = await scopeOf(locals, request);
    if ("error" in scoped) {
      return fail(403, { message: scoped.error });
    }
    const reason = String(scoped.body.get("reason") ?? "").trim();

    if (reason.length < 10) {
      return fail(400, {
        message:
          "Name the problem in 10 characters or more. The student reads it.",
      });
    }

    const result = await returnWar({
      actor: scoped.actor,
      reason,
      submissionId: params.id,
    });

    if (!result.ok) {
      return fail(ojtFailureStatus(result.failure), {
        message: result.failure.message,
      });
    }

    return {
      changed: true,
      notice: "The report is back with the student. Its hours do not count.",
    };
  },
} satisfies Actions;
