import {
  verificationQueue,
  updateVerification,
} from "@catalyst-v2/core/verification";
import { fail } from "@sveltejs/kit";
import { Schema } from "effect";

import { reviewFailure } from "#lib/features/companies/verification/review-feedback.server.ts";
import { loadRoleHome } from "#lib/features/role-home/role-home.server.ts";
import { runServerEffect } from "#lib/server/effect-result.server.ts";

import type { Actions, PageServerLoad } from "./$types";

export const load = (async ({ locals, url, cookies }) => {
  const { actor, account } = await loadRoleHome(locals.session, "auditor");

  const filters = Object.fromEntries(
    [...url.searchParams].filter(([, value]) => value !== "")
  );

  const result = await runServerEffect(verificationQueue(actor, filters));

  if (!result.ok) {
    console.error(result.error);
  }

  const outcome = cookies.get("registration-result");

  if (outcome !== undefined) {
    cookies.delete("registration-result", { path: "/auditor/queue" });
  }

  return { outcome, account, filters, queue: result.ok ? result.value : null };
}) satisfies PageServerLoad;

export const actions = {
  default: async ({ locals, request }) => {
    const { actor } = await loadRoleHome(locals.session, "auditor");
    const body = await request.formData();
    const reference = body.get("reference");

    if (!Schema.is(Schema.NonEmptyString)(reference)) {
      const message = "Choose a request.";

      return fail(400, {
        error: message,
        fieldErrors: { reference: message },
        message,
      });
    }

    const result = await runServerEffect(
      updateVerification(actor, { reference, action: "claim" })
    );

    if (!result.ok) {
      return reviewFailure(result.error);
    }

    if (!result.value) {
      const message = "This request is no longer available to claim.";

      return fail(409, { error: message, fieldErrors: {}, message });
    }

    return {
      message: `You claimed ${reference}. Find it in My reviews.`,
      ok: true,
    };
  },
} satisfies Actions;
