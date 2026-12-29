import {
  completionDecisionSchema,
  readCompletion,
  reviewCompletion,
} from "@catalyst-v2/core/ojt-records";
import { error, fail } from "@sveltejs/kit";
import { Schema, Result } from "effect";

import { loadRoleHome } from "#lib/features/role-home/role-home.server.ts";
import { runServerEffect } from "#lib/server/effect-result.server.ts";
import { diagnose } from "#lib/server/error-message.server.ts";

import type { PageServerLoad, Actions } from "./$types";

export const load = (async ({ locals, params }) => {
  const { actor } = await loadRoleHome(locals.session, "adviser");

  const result = await runServerEffect(
    readCompletion({ actor, placementId: params.placement })
  );

  if (!result.ok) {
    const failure = diagnose(result.error);
    error(failure.status ?? 500, failure.message);
  }

  return { review: result.value, placement: params.placement };
}) satisfies PageServerLoad;

export const actions = {
  review: async ({ locals, params, request }) => {
    const { actor } = await loadRoleHome(locals.session, "adviser");
    const fields = await request.formData();

    const decision = Schema.decodeUnknownResult(completionDecisionSchema)(
      fields.get("decision")
    );

    if (Result.isFailure(decision) || fields.get("confirm") !== "yes") {
      return fail(400, {
        fieldErrors: { confirm: "Check the confirmation box." },
        error: "Confirm the decision before continuing.",
      });
    }

    const result = await runServerEffect(
      reviewCompletion({
        actor,
        placementId: params.placement,
        decision: decision.success,
      })
    );

    if (!result.ok) {
      const failure = diagnose(result.error);

      return fail(failure.status ?? 500, {
        fieldErrors: { confirm: "" },
        error:
          failure.code === "CONFLICT"
            ? "The placement changed. Refresh and check the remaining items."
            : failure.message,
      });
    }

    return {
      message:
        decision.success === "ledger"
          ? "Physical Apprentice Ledger approved."
          : "Placement completed. Academic records are now read-only.",
    };
  },
} satisfies Actions;
