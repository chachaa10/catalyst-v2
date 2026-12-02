import { fail } from "@sveltejs/kit";
import { Effect } from "effect";
import { z } from "zod";

import { forgotPasswordSchema } from "#lib/auth/forms.ts";
import { runServerEffect } from "#lib/server/effect-result.server.ts";

import { auth } from "../../services";
import { field } from "../login/auth-action.server.js";
import type { AuthFormState } from "../login/form-transport.js";
import type { Actions } from "./$types";

const SENT = "If the account exists, a reset link is on the way.";
const UNAVAILABLE = "The password reset service is unavailable. Try again.";
const THROTTLED = "Too many requests. Wait a moment and try again.";

export const actions = {
  request: async (event) => {
    const data = await event.request.formData();
    const email = field(data, "email");
    const parsed = forgotPasswordSchema.safeParse({ email });
    if (!parsed.success) {
      return fail(400, {
        errors: z.flattenError(parsed.error).fieldErrors,
        values: { email },
      } satisfies AuthFormState);
    }

    const sent = await runServerEffect(
      Effect.tryPromise({
        catch: (error) => error,
        try: () =>
          auth.api.requestPasswordReset({
            asResponse: true,
            body: { email: parsed.data.email, redirectTo: "/reset-password" },
            headers: event.request.headers,
          }),
      })
    );
    if (!sent.ok) {
      return fail(503, { error: UNAVAILABLE } satisfies AuthFormState);
    }
    if (sent.value.status === 429) {
      return fail(429, { error: THROTTLED } satisfies AuthFormState);
    }
    if (!sent.value.ok) {
      return fail(503, { error: UNAVAILABLE } satisfies AuthFormState);
    }

    return { sent: true, status: SENT } satisfies AuthFormState;
  },
} satisfies Actions;
