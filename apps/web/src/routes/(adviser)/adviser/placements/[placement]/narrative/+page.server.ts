import {
  readNarrativeReview,
  reviewNarrative,
  narrativeReviewSchema,
} from "@catalyst-v2/core/ojt-records";
import { error, fail } from "@sveltejs/kit";
import { Schema, Result } from "effect";

import { loadRoleHome } from "#lib/features/role-home/role-home.server.ts";
import { pageOf } from "#lib/server/admin-load.server.ts";
import { runServerEffect } from "#lib/server/effect-result.server.ts";
import { diagnose } from "#lib/server/error-message.server.ts";

import type { PageServerLoad, Actions } from "./$types";

export const load = (async ({ locals, params, url }) => {
  const { actor } = await loadRoleHome(locals.session, "adviser");

  const response = await runServerEffect(
    readNarrativeReview({
      historyPage: pageOf(url.searchParams.get("history")),
      actor,
      placementId: params.placement,
    })
  );

  if (!response.ok) {
    const failure = diagnose(response.error);
    error(failure.status ?? 500, failure.message);
  }

  return { review: response.value, placement: params.placement };
}) satisfies PageServerLoad;

const messages = {
  disabled:
    "Digital pre-check disabled. Students may still provide a final digital copy.",
  optional: "Digital pre-check is now optional.",
  required: "Digital pre-check is now required before binding.",
  accept: "Pre-check approved. The student can bind the Narrative.",
  return: "Revision requested. The student must submit a new version.",
  revise: "Softbound returned for revision. Its receipt date was cleared.",
  record: "Softbound delivery recorded. Approval is pending.",
  approve: "Softbound received and approved. Placement completion is separate.",
};

export const actions = {
  review: async ({ locals, params, request }) => {
    const { actor } = await loadRoleHome(locals.session, "adviser");
    const fields = await request.formData();

    const decoded = Schema.decodeUnknownResult(narrativeReviewSchema)({
      action: fields.get("action"),
      physicalRevision: fields.get("physicalRevision"),
      revision: fields.get("revision"),
      section: fields.get("section") ?? "",
      feedback: fields.get("feedback") ?? "",
      comments: fields.get("comments") ?? "",
    });

    if (Result.isFailure(decoded)) {
      return fail(400, {
        fieldErrors: {
          feedback: "Check the section, comments and feedback lengths.",
        },
        error: "Check the review choice and feedback length.",
      });
    }

    const result = await runServerEffect(
      reviewNarrative({
        actor,
        placementId: params.placement,
        ...decoded.success,
      })
    );

    if (!result.ok) {
      const failure = diagnose(result.error);

      return fail(failure.status ?? 500, {
        fieldErrors:
          failure.code === "VALIDATION"
            ? {
                feedback:
                  "Provide the section and at least five characters of feedback.",
              }
            : {},
        error:
          failure.code === "VALIDATION"
            ? "Enter a section and at least five characters of revision feedback."
            : failure.message,
      });
    }

    const { action, previousMode } = result.value;

    return {
      message: ["required", "disabled", "optional"].includes(action)
        ? `Digital pre-check changed from ${previousMode} to ${action}. ${messages[action]}`
        : messages[action],
    };
  },
} satisfies Actions;
