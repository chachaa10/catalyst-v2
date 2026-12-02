import { fail } from "@sveltejs/kit";

import { reviewBackLink } from "#lib/ojt/review-queue.js";
import {
  decideNarrativeReport,
  getAdviserPlacement,
  ojtFailureStatus,
  requireOjt,
} from "#lib/server/ojt/gateway.server.js";

import { adviserActor } from "../../adviser-request.server.js";
import type { Actions, PageServerLoad } from "./$types";

/** ADV-WF-002. Adviser acceptance completes OJT. */
export const load = (async ({ depends, parent, params, url }) => {
  depends("app:adviser");
  const { actor } = await parent();

  return {
    // A case opened from the review queue returns to the same filter and row.
    back: reviewBackLink(url.searchParams.get("from"), {
      href: "/adviser/placements",
      label: "Back to the students",
    }),
    placement: requireOjt(
      await getAdviserPlacement({ actor, placementId: params.id })
    ),
    scope: {
      assignmentId: actor.assignmentId,
      role: actor.role,
      userId: actor.userId,
    },
  };
}) satisfies PageServerLoad;

export const actions = {
  decideNarrative: async ({ locals, request }) => {
    const actor = await adviserActor(locals);
    const body = await request.formData();
    const assignment = body.get("assignment");
    if (assignment !== null && assignment !== actor.assignmentId) {
      return fail(403, {
        message: "The active role changed. Reopen the report.",
      });
    }
    const submissionId = String(body.get("submissionId") ?? "");
    const decision =
      body.get("decision") === "returned" ? "returned" : "accepted";
    const reason = String(body.get("reason") ?? "").trim();

    if (decision === "returned" && reason.length < 10) {
      return fail(400, {
        message:
          "Name the problem in 10 characters or more. The student reads it.",
      });
    }

    const result = await decideNarrativeReport({
      actor,
      decision,
      reason,
      submissionId,
    });

    if (!result.ok) {
      return fail(ojtFailureStatus(result.failure), {
        message: result.failure.message,
      });
    }

    return {
      changed: true,
      notice:
        decision === "accepted"
          ? "The finished report is accepted. OJT is complete. The official grade stays with the school."
          : "The report is back with the student. OJT stays open.",
    };
  },
} satisfies Actions;
