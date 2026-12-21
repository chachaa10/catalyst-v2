import { fail, redirect } from "@sveltejs/kit";
import type { Actions, ServerLoad } from "@sveltejs/kit";
import { Schema } from "effect";

import { forgotPasswordSchema } from "#lib/auth/forms.ts";
import { textOf } from "#lib/server/admin-load.server.ts";
import { settle } from "#lib/settle.ts";
import { auth } from "@/services";

const UNAVAILABLE =
  "The password reset service is unavailable. Try again later.";

const THROTTLED = "Too many requests. Wait a moment and try again.";

export const load: ServerLoad = ({ locals }) => {
  if (locals.session) {
    redirect(307, "/");
  }

  return {};
};

export const actions = {
  default: async ({ request }) => {
    const formData = await request.formData();
    const email = textOf(formData, "email");

    const decoded = Schema.decodeResult(forgotPasswordSchema.fields.email)(
      email
    );

    if (decoded._tag === "Failure") {
      return fail(400, {
        email,
        error: undefined,
        errors: { email: "Enter a valid email address." },
        sent: false,
      });
    }

    const sent = await settle(
      async () =>
        await auth.api.requestPasswordReset({
          asResponse: true,
          body: { email: decoded.success, redirectTo: "/reset-password" },
          headers: request.headers,
        })
    );

    if (!sent.ok) {
      return fail(503, {
        email,
        error: UNAVAILABLE,
        errors: undefined,
        sent: false,
      });
    }

    if (sent.value.status === 429) {
      return fail(429, {
        email,
        error: THROTTLED,
        errors: undefined,
        sent: false,
      });
    }

    if (!sent.value.ok) {
      return fail(503, {
        email,
        error: UNAVAILABLE,
        errors: undefined,
        sent: false,
      });
    }

    return { email, error: undefined, errors: undefined, sent: true };
  },
} satisfies Actions;
