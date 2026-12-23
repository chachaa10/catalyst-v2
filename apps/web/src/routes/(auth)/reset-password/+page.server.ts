import { PASSWORD_POLICY_MESSAGE } from "@catalyst-v2/auth/password-policy";
import { replaceRecoveryPassword } from "@catalyst-v2/core/identity";
import { fail, redirect } from "@sveltejs/kit";
import type { Actions, ServerLoad } from "@sveltejs/kit";
import { Schema } from "effect";

import { resetPasswordSchema } from "#lib/auth/forms.ts";
import { textOf } from "#lib/server/admin-load.server.ts";
import { runServerEffect } from "#lib/server/effect-result.server.ts";
import { settle } from "#lib/settle.ts";
import { auth } from "@/services";

const INVALID = "This reset link is invalid or expired. Request a new link.";

const valueOf = (formData: FormData, name: string) => {
  const value = formData.get(name);

  return value instanceof File || value === null ? "" : value;
};

export const load: ServerLoad = ({ locals, url }) => {
  if (locals.session) {
    redirect(307, "/");
  }

  return {
    assisted: url.searchParams.get("assisted") === "1",
    token: url.searchParams.get("token") ?? "",
  };
};

export const actions = {
  default: async ({ request }) => {
    const formData = await request.formData();
    const token = textOf(formData, "token");
    const password = valueOf(formData, "password");
    const confirmPassword = valueOf(formData, "confirmPassword");

    const decoded = Schema.decodeResult(resetPasswordSchema.fields.password)(
      password
    );

    const passwordError =
      decoded._tag === "Failure" ? PASSWORD_POLICY_MESSAGE : undefined;

    let confirmError: string | undefined;

    if (confirmPassword.length === 0) {
      confirmError = "Repeat the new password.";
    } else if (confirmPassword === password) {
      confirmError = undefined;
    } else {
      confirmError = "Passwords do not match.";
    }

    if (passwordError !== undefined || confirmError !== undefined) {
      return fail(400, {
        done: false,
        error: undefined,
        errors: { confirmPassword: confirmError, password: passwordError },
      });
    }

    if (formData.has("temporaryPassword")) {
      const result = await runServerEffect(
        replaceRecoveryPassword({
          temporaryPassword: valueOf(formData, "temporaryPassword"),
          password,
        })
      );

      if (!result.ok) {
        return fail(500, {
          done: false,
          error: "The password could not be changed. Try again later.",
          errors: undefined,
        });
      }

      if (!result.value) {
        return fail(400, {
          done: false,
          error: undefined,
          errors: {
            temporaryPassword:
              "Enter a valid, unused temporary password and choose a different new password.",
          },
        });
      }

      return { done: true, error: undefined, errors: undefined };
    }

    if (!token) {
      return fail(400, { done: false, error: INVALID, errors: undefined });
    }

    const reset = await settle(
      async () =>
        await auth.api.resetPassword({
          asResponse: true,
          body: { newPassword: password, token },
          headers: request.headers,
        })
    );

    if (!reset.ok || !reset.value.ok) {
      return fail(400, { done: false, error: INVALID, errors: undefined });
    }

    return { done: true, error: undefined, errors: undefined };
  },
} satisfies Actions;
