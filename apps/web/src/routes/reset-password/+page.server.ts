import { fail } from "@sveltejs/kit";
import { Data, Effect } from "effect";
import { z } from "zod";

import { resetPasswordSchema } from "#lib/auth/forms.ts";
import { runServerEffect } from "#lib/server/effect-result.server.ts";
import { field } from "@/routes/login/auth-action.server.js";
import type { AuthFormState } from "@/routes/login/form-transport.js";
import { auth } from "@/services";

import type { Actions } from "./$types";

const INVALID = "This reset link is invalid or expired. Request a new link.";

class PasswordResetFailure extends Data.TaggedError("PasswordResetFailure")<{
  readonly cause: unknown;
}> {}

export const actions = {
  reset: async (event) => {
    const data = await event.request.formData();
    const token = field(data, "token");

    const values = {
      confirmPassword: field(data, "confirmPassword"),
      password: field(data, "password"),
    };

    const parsed = resetPasswordSchema.safeParse(values);

    if (!parsed.success) {
      return fail(400, {
        errors: z.flattenError(parsed.error).fieldErrors,
      } satisfies AuthFormState);
    }

    if (!token) {
      return fail(400, { error: INVALID } satisfies AuthFormState);
    }

    const reset = await runServerEffect(
      Effect.tryPromise({
        catch: (cause) => new PasswordResetFailure({ cause }),
        try: async () =>
          await auth.api.resetPassword({
            asResponse: true,
            body: { newPassword: parsed.data.password, token },
            headers: event.request.headers,
          }),
      })
    );

    if (!reset.ok || !reset.value.ok) {
      return fail(400, { error: INVALID } satisfies AuthFormState);
    }

    return {
      done: true,
      status: "Password updated. Return to login and sign in.",
    } satisfies AuthFormState;
  },
} satisfies Actions;
