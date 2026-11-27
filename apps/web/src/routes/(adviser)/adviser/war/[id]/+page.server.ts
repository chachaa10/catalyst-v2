import { fail } from "@sveltejs/kit";

import { reviewBackLink } from "#lib/ojt/review-queue.js";
import { actorForRequest } from "#lib/server/ojt/actor.server.js";
import {
  getAdviserWar,
  ojtFailureStatus,
  recordWarHours,
  requireOjt,
  returnWar,
} from "#lib/server/ojt/gateway.server.js";

import type { Actions, PageServerLoad } from "./$types";

/** ADV-WF-001. The adviser records the total that the signed copy shows. */
export const load = (async ({ parent, params, url }) => {
  const { actor } = await parent();

  return {
    // A case opened from the review queue returns to the same filter and row.
    back: reviewBackLink(url.searchParams.get("from"), {
      href: "/adviser/war",
      label: "Back to the queue",
    }),
    week: requireOjt(await getAdviserWar({ actor, submissionId: params.id })),
  };
}) satisfies PageServerLoad;

export const actions = {
  recordHours: async ({ locals, params, request }) => {
    const actor = await actorForRequest(locals.session, "adviser");
    const body = await request.formData();
    const hours = Math.trunc(Number(body.get("hours") ?? "0"));
    const minutes = Math.trunc(Number(body.get("minutes") ?? "0"));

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
      actor,
      minutes: hours * 60 + minutes,
      submissionId: params.id,
    });

    if (!result.ok) {
      return fail(ojtFailureStatus(result.failure), {
        message: result.failure.message,
      });
    }

    return {
      notice: `Hours recorded: ${hours} h ${minutes} min. The student sees the new total.`,
    };
  },
  returnForCorrection: async ({ locals, params, request }) => {
    const actor = await actorForRequest(locals.session, "adviser");
    const body = await request.formData();
    const reason = String(body.get("reason") ?? "").trim();

    if (reason.length < 10) {
      return fail(400, {
        message:
          "Name the problem in 10 characters or more. The student reads it.",
      });
    }

    const result = await returnWar({
      actor,
      reason,
      submissionId: params.id,
    });

    if (!result.ok) {
      return fail(ojtFailureStatus(result.failure), {
        message: result.failure.message,
      });
    }

    return {
      notice: "The report is back with the student. Its hours do not count.",
    };
  },
} satisfies Actions;
