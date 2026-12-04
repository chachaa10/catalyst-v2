import { fail } from "@sveltejs/kit";

import { reviewBackLink } from "#lib/ojt/review-queue.js";
import {
  decideNarrativeReport,
  getAdviserPlacement,
  ojtFailureStatus,
  requireOjt,
} from "#lib/server/ojt/gateway.server.js";
import type { OjtFailure } from "#lib/server/ojt/gateway.server.js";
import { adviserActor } from "@/routes/(adviser)/adviser/adviser-request.server.js";

import type { Actions, PageServerLoad } from "./$types";

export const load = (async ({ depends, parent, params, url }) => {
  depends("app:adviser");
  const { actor } = await parent();

  const placementResult = await getAdviserPlacement({
    actor,
    placementId: params.id,
  });

  const placementRead =
    "failure" in placementResult
      ? ({ failure: placementResult.failure, ok: false } as const)
      : ({ ok: true, value: placementResult.value } as const);

  return {
    back: reviewBackLink(url.searchParams.get("from"), {
      href: "/adviser/placements",
      label: "Back to the students",
    }),
    placement: requireOjt(placementRead),
    scope: {
      assignmentId: actor.assignmentId,
      role: actor.role,
      userId: actor.userId,
    },
  };
}) satisfies PageServerLoad;

const isString = (value: FormDataEntryValue | null): value is string =>
  typeof value === "string";

const isOjtFailure = (value: unknown): value is OjtFailure =>
  typeof value === "object" &&
  value !== null &&
  "code" in value &&
  "message" in value;

const formText = (body: FormData, name: string) => {
  const value = body.get(name);

  return isString(value) ? value : "";
};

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

    const submissionId = formText(body, "submissionId");

    const decision =
      body.get("decision") === "returned" ? "returned" : "accepted";

    const reason = formText(body, "reason").trim();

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

    if ("failure" in result) {
      const failure: unknown = result.failure;

      if (!isOjtFailure(failure)) {
        return fail(500, {
          message: "The report decision failed. Reopen the case.",
        });
      }

      return fail(ojtFailureStatus(failure), {
        message: failure.message,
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
