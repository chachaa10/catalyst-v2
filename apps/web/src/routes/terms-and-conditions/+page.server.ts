import {
  acceptTerms,
  getActor,
  getTermsStatus,
} from "@catalyst-v2/core/identity";
import { fail, redirect } from "@sveltejs/kit";
import type { Actions, ServerLoad } from "@sveltejs/kit";

import { runServerEffect } from "#lib/server/effect-result.server.ts";
import { roleHomeFor } from "#lib/server/role-guard.ts";

export const load: ServerLoad = async ({ locals }) => {
  const { session } = locals;

  if (!session || !session.user.emailVerified) {
    return { pendingVersion: null, signedIn: false };
  }

  const status = await runServerEffect(getTermsStatus(session.user.id));

  return {
    pendingVersion: status.ok ? (status.value.pending?.version ?? null) : null,
    signedIn: true,
  };
};

export const actions = {
  default: async ({ locals, request }) => {
    const { session } = locals;

    if (!session) {
      return fail(401, { error: "Sign in again to accept the Terms." });
    }

    if (!session.user.emailVerified) {
      return fail(403, {
        error: "Verify your email, then sign in again.",
      });
    }

    const formData = await request.formData();

    if (formData.get("agree") !== "on") {
      return fail(400, {
        error: "Tick the box to accept the Terms and continue.",
      });
    }

    const status = await runServerEffect(getTermsStatus(session.user.id));

    const version = status.ok ? status.value.pending?.version : undefined;

    if (!status.ok || version === undefined) {
      return fail(400, {
        error: "There is no pending Terms version to accept.",
      });
    }

    const actor = await runServerEffect(getActor({ userId: session.user.id }));

    if (!actor.ok || actor.value === null) {
      return redirect(303, "/login");
    }

    const accepted = await runServerEffect(
      acceptTerms({ userId: session.user.id, version })
    );

    if (!accepted.ok) {
      return fail(409, {
        error: "The Terms changed. Read the current Terms and try again.",
      });
    }

    return redirect(303, roleHomeFor(actor.value.role));
  },
} satisfies Actions;
