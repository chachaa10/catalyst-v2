import { acceptTerms, getTermsStatus } from "@catalyst-v2/core/identity";
import { AppError } from "@catalyst-v2/core/shared/errors";
import { fail, redirect } from "@sveltejs/kit";
import { z } from "zod";

import { runServerEffect } from "@/lib/server/effect-result.server";

import type { Actions, PageServerLoad } from "./$types";
import { acceptTermsSchema } from "./schema";

const field = (data: FormData, name: string) => {
  const parsed = z.string().safeParse(data.get(name));

  return parsed.success ? parsed.data : "";
};

export const load = (async ({ locals, setHeaders }) => {
  setHeaders({ "cache-control": "private, no-store" });
  const user = locals.session?.user;

  const result = await runServerEffect(
    getTermsStatus(user?.emailVerified === true ? user.id : null)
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
}) satisfies PageServerLoad;

export const actions = {
  accept: async ({ locals, request }) => {
    const user = locals.session?.user;

    if (user?.emailVerified !== true) {
      redirect(303, "/login");
    }

    const data = await request.formData();
    const version = field(data, "version");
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
        const message = z.string().safeParse(result.error.message);

        return fail(409, {
          error: message.success
            ? message.data
            : "The terms changed. Reload this page.",
        });
      }

      return fail(503, {
        error: "Could not record your acceptance. Try again.",
      });
    }

    return redirect(303, "/dashboard");
  },
} satisfies Actions;
