import { acceptTerms, getTermsStatus } from "@catalyst-v2/core/identity";
import { AppError } from "@catalyst-v2/core/shared/errors";
import { fail, redirect } from "@sveltejs/kit";
import { message, superValidate } from "sveltekit-superforms";
import { zod4 } from "sveltekit-superforms/adapters";

import { runServerEffect } from "../../lib/server/effect-result.server";
import type { Actions, PageServerLoad } from "./$types";
import { acceptTermsSchema } from "./schema";

const adapter = zod4(acceptTermsSchema);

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
    form: await superValidate({ version: pending?.version ?? "" }, adapter),
    pending: pending !== null,
    terms: current,
    termsUnavailable: !result.ok,
  };
};

export const actions = {
  default: async ({ locals, request }) => {
    const user = locals.session?.user;
    if (!user?.emailVerified) {
      redirect(303, "/login");
    }

    const form = await superValidate(request, adapter);
    if (!form.valid) {
      return fail(400, { form });
    }

    const result = await runServerEffect(
      acceptTerms({ userId: user.id, version: form.data.version })
    );

    if (!result.ok) {
      if (
        result.error instanceof AppError &&
        result.error.code === "CONFLICT"
      ) {
        return message(form, result.error.message, { status: 409 });
      }

      return message(form, "Could not record your acceptance. Try again.", {
        status: 503,
      });
    }

    redirect(303, "/dashboard");
  },
} satisfies Actions;
