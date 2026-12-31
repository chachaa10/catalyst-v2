import { getActor } from "@catalyst-v2/core/identity";
import { fail, redirect } from "@sveltejs/kit";
import type { Actions, ServerLoad } from "@sveltejs/kit";
import { Option, Schema } from "effect";

import { textOf } from "#lib/server/admin-load.server.ts";
import { runServerEffect } from "#lib/server/effect-result.server.ts";
import { authErrorCode, forwardSetCookies } from "#lib/server/mfa.server.ts";
import { roleHomeFor } from "#lib/server/role-guard.ts";
import { settle } from "#lib/settle.ts";
import { auth } from "@/services";

const errorBodySchema = Schema.Struct({
  code: Schema.optional(Schema.String),
});

const methodOf = (url: URL) => {
  const raw = url.searchParams.get("method");

  if (raw === "totp" || url.searchParams.has("/totp")) {
    return "totp";
  }

  if (raw === "recovery" || url.searchParams.has("/recovery")) {
    return "recovery";
  }

  return "otp";
};

const responseErrorCode = async (response: Response) => {
  const parsed = await settle(async () => {
    const body: unknown = await response.json();

    return body;
  });

  if (!parsed.ok) {
    return null;
  }

  const decoded = Schema.decodeUnknownOption(errorBodySchema)(parsed.value);

  return Option.getOrNull(decoded)?.code ?? null;
};

const failureFor = (code: string | null) => {
  if (code === "INVALID_CODE") {
    return {
      error: undefined,
      errors: { code: "Enter the current verification code." },
      status: 400,
    };
  }

  if (code === "OTP_HAS_EXPIRED") {
    return {
      error: "This code expired. Send a new code and try again.",
      errors: undefined,
      status: 400,
    };
  }

  if (
    code === "TOO_MANY_ATTEMPTS_REQUEST_NEW_CODE" ||
    code === "ACCOUNT_TEMPORARILY_LOCKED"
  ) {
    return {
      error: "Too many attempts. Wait a moment and try again.",
      errors: undefined,
      status: 429,
    };
  }

  if (code === "INVALID_TWO_FACTOR_COOKIE") {
    return {
      error: "Sign in again to request a verification code.",
      errors: undefined,
      status: 400,
    };
  }

  if (code === "INVALID_BACKUP_CODE") {
    return {
      error: undefined,
      errors: { code: "Enter an unused recovery code." },
      status: 400,
    };
  }

  if (code === "TOTP_REQUIRED") {
    return {
      error: "Admin accounts must use an authenticator app.",
      errors: undefined,
      status: 400,
    };
  }

  if (code === "EMAIL_OTP_REQUIRED") {
    return {
      error: "This account must use its email verification code.",
      errors: undefined,
      status: 400,
    };
  }

  if (code === "TOTP_NOT_ENABLED" || code === "BACKUP_CODES_NOT_ENABLED") {
    return {
      error: "Authenticator verification is not configured for this account.",
      errors: undefined,
      status: 400,
    };
  }

  return {
    error: "The verification code is not correct. Try again.",
    errors: undefined,
    status: 400,
  };
};

const failureCode = async (outcome: Awaited<ReturnType<typeof settle>>) => {
  if (!outcome.ok) {
    return authErrorCode(outcome.error);
  }

  const response = outcome.value;

  if (!(response instanceof Response)) {
    return null;
  }

  return await responseErrorCode(response);
};

export const load: ServerLoad = async ({ locals, url }) => {
  const { session } = locals;

  if (session && session.user.emailVerified) {
    const loaded = await runServerEffect(getActor({ userId: session.user.id }));

    if (loaded.ok && loaded.value !== null) {
      redirect(303, roleHomeFor(loaded.value.role));
    }
  }

  return { method: methodOf(url) };
};

export const actions = {
  otp: async ({ cookies, request }) => {
    const formData = await request.formData();
    const code = textOf(formData, "code");

    if (!/^\d{6}$/u.test(code)) {
      return fail(400, {
        error: undefined,
        errors: { code: "Enter the 6-digit code from your email." },
        sent: undefined,
      });
    }

    const verified = await settle(
      async () =>
        await auth.api.verifyTwoFactorOTP({
          asResponse: true,
          body: { code },
          headers: request.headers,
        })
    );

    if (!verified.ok || !verified.value.ok) {
      const codeValue = await failureCode(verified);
      const failure = failureFor(codeValue);

      return fail(failure.status, {
        error: failure.error,
        errors: failure.errors,
        sent: undefined,
      });
    }

    forwardSetCookies(cookies, verified.value.headers);

    return redirect(303, "/");
  },
  sendOtp: async ({ request }) => {
    const sent = await settle(
      async () => await auth.api.sendTwoFactorOTP({ headers: request.headers })
    );

    if (!sent.ok) {
      const code = authErrorCode(sent.error);

      if (
        code === "RATE_LIMITED" ||
        code === "TOO_MANY_REQUESTS" ||
        code === "TOTP_REQUIRED"
      ) {
        return fail(429, {
          error:
            code === "TOTP_REQUIRED"
              ? "Admin accounts must use an authenticator app."
              : "Too many code requests. Wait a moment and try again.",
          errors: undefined,
          sent: false,
        });
      }

      return fail(503, {
        error: "We could not send a code. Try again later.",
        errors: undefined,
        sent: false,
      });
    }

    return { error: undefined, errors: undefined, sent: true };
  },
  totp: async ({ cookies, request }) => {
    const formData = await request.formData();
    const code = textOf(formData, "code");

    if (!/^\d{6}$/u.test(code)) {
      return fail(400, {
        error: undefined,
        errors: { code: "Enter the 6-digit code from your authenticator app." },
        sent: undefined,
      });
    }

    const verified = await settle(
      async () =>
        await auth.api.verifyTOTP({
          asResponse: true,
          body: { code },
          headers: request.headers,
        })
    );

    if (!verified.ok || !verified.value.ok) {
      const codeValue = await failureCode(verified);
      const failure = failureFor(codeValue);

      return fail(failure.status, {
        error: failure.error,
        errors: failure.errors,
        sent: undefined,
      });
    }

    forwardSetCookies(cookies, verified.value.headers);

    return redirect(303, "/");
  },
  recovery: async ({ cookies, request }) => {
    const formData = await request.formData();
    const code = textOf(formData, "code");

    if (code.length === 0) {
      return fail(400, {
        error: undefined,
        errors: { code: "Enter a recovery code." },
        sent: undefined,
      });
    }

    const verified = await settle(
      async () =>
        await auth.api.verifyBackupCode({
          asResponse: true,
          body: { code },
          headers: request.headers,
        })
    );

    if (!verified.ok || !verified.value.ok) {
      const codeValue = await failureCode(verified);
      const failure = failureFor(codeValue);

      return fail(failure.status, {
        error: failure.error,
        errors: failure.errors,
        sent: undefined,
      });
    }

    forwardSetCookies(cookies, verified.value.headers);

    return redirect(303, "/");
  },
} satisfies Actions;
