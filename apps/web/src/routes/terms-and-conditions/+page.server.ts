import { acceptTerms, getTermsStatus } from "@catalyst-v2/core/identity";
import { AppError } from "@catalyst-v2/core/shared/errors";
import { fail, redirect } from "@sveltejs/kit";
import { z } from "zod";

import { runServerEffect } from "../../lib/server/effect-result.server";
import type { Actions, PageServerLoad } from "./$types";
import { acceptTermsSchema } from "./schema";

/**
 * Cache policy: the published copy and the signed-in user's acceptance state
 * are private, request-scoped reads. The page sends `private, no-store` and
 * never uses a shared or Query cache for them. Acceptance is a write and is
 * never cached.
 */
export const load: PageServerLoad = async ({ locals, setHeaders }) => {
  setHeaders({ "cache-control": "private, no-store" });
  const user = locals.session?.user;
  const result = await runServerEffect(
    getTermsStatus(user?.emailVerified ? user.id : null)
  );

  if (!result.ok) {
    locals.log.warn("Terms lookup failed. Showing a read-only draft.");
  }

  const current = result.ok ? result.value.current : null;
  const pending = result.ok ? result.value.pending : null;
  return {
    pending: pending !== null,
    terms: current,
    termsUnavailable: !result.ok,
    version: pending?.version ?? "",
  };
};

export const actions = {
  accept: async ({ locals, request }) => {
    const user = locals.session?.user;
    if (!user?.emailVerified) {
      redirect(303, "/login");
    }

    const data = await request.formData();
    const version = String(data.get("version") ?? "");
    const parsed = acceptTermsSchema.safeParse({ version });
    if (!parsed.success) {
      return fail(400, {
        error: "Reload this page and read the current Terms.",
        errors: z.flattenError(parsed.error).fieldErrors,
      });
    }

    const result = await runServerEffect(
      acceptTerms({ userId: user.id, version: parsed.data.version })
    );

    if (!result.ok) {
      if (
        result.error instanceof AppError &&
        result.error.code === "CONFLICT"
      ) {
        return fail(409, { error: result.error.message });
      }

      return fail(503, {
        error: "Could not record your acceptance. Try again.",
      });
    }

    redirect(303, "/dashboard");
  },
} satisfies Actions;
