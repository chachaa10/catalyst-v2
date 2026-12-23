import { MFA_ENROLLMENT_HEADER, mfaEnrollmentToken } from "@catalyst-v2/auth";
import { getActor } from "@catalyst-v2/core/identity";
import { fail, redirect } from "@sveltejs/kit";
import type { Actions, Cookies, ServerLoad } from "@sveltejs/kit";
import { Option, Schema } from "effect";

import { forgotPasswordSchema } from "#lib/auth/forms.ts";
import { textOf } from "#lib/server/admin-load.server.ts";
import { runServerEffect } from "#lib/server/effect-result.server.ts";
import {
  authErrorCode,
  consumeEnrollmentSetup,
  createEnrollmentSetup,
  forwardSetCookies,
  readEnrollmentSetup,
  requestHeadersFromResponse,
  requestHeadersFromSetCookies,
} from "#lib/server/mfa.server.ts";
import type { EnrollmentSetupPayload } from "#lib/server/mfa.server.ts";
import { roleHomeFor } from "#lib/server/role-guard.ts";
import { settle } from "#lib/settle.ts";
import { ENV } from "@/env.server";
import { auth, db } from "@/services";

const userSchema = Schema.Struct({
  emailVerified: Schema.optional(Schema.Boolean),
  id: Schema.String,
});

const signInBodySchema = Schema.Struct({
  twoFactorRedirect: Schema.optional(Schema.Boolean),
  user: Schema.optional(userSchema),
});

const enabledTotpSchema = Schema.Struct({
  backupCodes: Schema.Array(Schema.String),
  method: Schema.String,
  totpURI: Schema.String,
});

const authErrorSchema = Schema.Struct({
  code: Schema.optional(Schema.String),
});

interface LoginFieldErrors {
  code?: string;
  email?: string;
  password?: string;
}

interface EnrollmentView {
  backupCodes: readonly string[];
  manualKey: string;
  otpAuthUri: string;
}

const enrollmentOf = (input: {
  backupCodes: readonly string[];
  totpURI: string;
}) => {
  const match = /[?&]secret=(?<secret>[^&]+)/u.exec(input.totpURI);

  return {
    backupCodes: input.backupCodes,
    manualKey: match?.groups?.["secret"] ?? "",
    otpAuthUri: input.totpURI,
  };
};

const enrollmentFromSetup = (setup: EnrollmentSetupPayload) =>
  enrollmentOf(setup);

const loginFields = (input: { email: string; password: string }) => {
  const decoded = Schema.decodeResult(forgotPasswordSchema.fields.email)(
    input.email
  );

  const validEmail = decoded._tag === "Success" ? decoded.success : null;
  const errors: LoginFieldErrors = {};

  if (validEmail === null) {
    errors.email = "Enter a valid email address.";
  }

  if (input.password.length === 0) {
    errors.password = "Enter your password.";
  }

  if (validEmail === null) {
    return { _tag: "invalid" as const, errors };
  }

  if (errors.password !== undefined) {
    return { _tag: "invalid" as const, errors };
  }

  return { _tag: "valid" as const, email: validEmail };
};

const loginFailure = (input: {
  email: string;
  enrollment?: EnrollmentView | undefined;
  error?: string | undefined;
  errors?: LoginFieldErrors | undefined;
}) => input;

const signInFailure = async (email: string, response: Response) => {
  if (response.status === 429) {
    return fail(429, {
      email,
      error: "Too many requests. Wait a moment and try again.",
      errors: undefined,
    });
  }

  const body = await settle(async () => {
    const parsed: unknown = await response.json();

    return parsed;
  });

  const decoded = body.ok
    ? Schema.decodeUnknownOption(authErrorSchema)(body.value)
    : Option.none();

  const code = Option.getOrNull(decoded)?.code ?? null;

  if (response.status === 403 && code === "EMAIL_NOT_VERIFIED") {
    return fail(403, {
      email,
      error: "Verify your email, then sign in again.",
      errors: undefined,
    });
  }

  if (response.status === 403 && code === "TOTP_ENROLLMENT_REQUIRED") {
    return fail(403, {
      email,
      error:
        "Sign in from the Catalyst sign-in page to set up your authenticator.",
      errors: undefined,
    });
  }

  return fail(401, {
    email,
    error: "The email or password is not correct.",
    errors: undefined,
  });
};

const completeEnrollmentFailure = (input: {
  email: string;
  problem: unknown;
  setup: EnrollmentSetupPayload | null;
}) => {
  const code = authErrorCode(input.problem);

  if (code === "INVALID_CODE") {
    const message = "Enter the current code from your authenticator app.";

    return fail(
      400,
      loginFailure({
        email: input.email,
        enrollment:
          input.setup === null ? undefined : enrollmentFromSetup(input.setup),
        error: undefined,
        errors: { code: message },
      })
    );
  }

  if (
    code === "ACCOUNT_TEMPORARILY_LOCKED" ||
    code === "TOO_MANY_ATTEMPTS_REQUEST_NEW_CODE"
  ) {
    return fail(
      429,
      loginFailure({
        email: input.email,
        enrollment:
          input.setup === null ? undefined : enrollmentFromSetup(input.setup),
        error: "Too many attempts. Wait a moment and try again.",
        errors: undefined,
      })
    );
  }

  return fail(
    400,
    loginFailure({
      email: input.email,
      enrollment:
        input.setup === null ? undefined : enrollmentFromSetup(input.setup),
      error:
        input.setup === null
          ? "Your setup session expired. Sign in again to set up your authenticator."
          : "We could not finish setting up your authenticator. Try again.",
      errors: undefined,
    })
  );
};

const redirectToMfaChallenge = async (input: {
  cookies: Cookies;
  email: string;
  loginEmail: string;
  response: Response;
}) => {
  const target = await settle(
    async () =>
      await db.user.findUnique({
        select: { role: true },
        where: { email: input.loginEmail.toLowerCase() },
      })
  );

  if (!target.ok || target.value === null) {
    return fail(
      503,
      loginFailure({
        email: input.email,
        error: "Sign-in is unavailable. Try again later.",
        errors: undefined,
      })
    );
  }

  if (target.value.role !== "admin") {
    const challengeHeaders = requestHeadersFromResponse(input.response.headers);

    await settle(
      async () => await auth.api.sendTwoFactorOTP({ headers: challengeHeaders })
    );
  }

  forwardSetCookies(input.cookies, input.response.headers);

  return redirect(
    303,
    target.value.role === "admin"
      ? "/login/mfa?method=totp"
      : "/login/mfa?method=otp"
  );
};

const completeAdminEnrollment = async (input: {
  cookies: Cookies;
  email: string;
  password: string;
  responseHeaders: Headers;
  userId: string;
}) => {
  const existing = await settle(
    async () =>
      await db.twoFactor.findFirst({
        select: { id: true },
        where: { userId: BigInt(input.userId), verified: true },
      })
  );

  if (!existing.ok || existing.value !== null) {
    return fail(
      403,
      loginFailure({
        email: input.email,
        error: "Two-factor sign-in is required. Sign in again.",
        errors: undefined,
      })
    );
  }

  const sessionHeaders = requestHeadersFromResponse(input.responseHeaders);

  const enabled = await settle(
    async () =>
      await auth.api.enableTwoFactor({
        body: { method: "totp", password: input.password },
        headers: sessionHeaders,
      })
  );

  if (!enabled.ok) {
    return fail(
      503,
      loginFailure({
        email: input.email,
        error: "Authenticator setup is unavailable. Try again later.",
        errors: undefined,
      })
    );
  }

  const enabledDecoded = Schema.decodeUnknownOption(enabledTotpSchema)(
    enabled.value
  );

  if (Option.isNone(enabledDecoded)) {
    return fail(
      503,
      loginFailure({
        email: input.email,
        error: "Authenticator setup is unavailable. Try again later.",
        errors: undefined,
      })
    );
  }

  const enrollment = enrollmentOf(enabledDecoded.value);

  const stored = await settle(
    async () =>
      await createEnrollmentSetup({
        cookies: input.cookies,
        database: db,
        headers: input.responseHeaders,
        payload: {
          backupCodes: enrollment.backupCodes,
          totpURI: enabledDecoded.value.totpURI,
          userId: input.userId,
        },
      })
  );

  if (!stored.ok) {
    return fail(
      503,
      loginFailure({
        email: input.email,
        error: "Authenticator setup is unavailable. Try again later.",
        errors: undefined,
      })
    );
  }

  return {
    email: input.email,
    enrollment,
    error: undefined,
    errors: undefined,
  };
};

export const load: ServerLoad = async ({ locals, url }) => {
  const { session } = locals;

  if (session && session.user.emailVerified) {
    const loaded = await runServerEffect(getActor({ userId: session.user.id }));

    if (loaded.ok && loaded.value !== null) {
      redirect(303, roleHomeFor(loaded.value.role));
    }
  }

  return {
    reset: url.searchParams.get("reset") === "1",
    verify:
      url.searchParams.get("verify") === "1" ||
      (session !== null && !session.user.emailVerified),
  };
};

export const actions = {
  signIn: async ({ cookies, request }) => {
    const formData = await request.formData();
    const email = textOf(formData, "email");
    const password = textOf(formData, "password");

    const fields = loginFields({ email, password });

    if (fields._tag === "invalid") {
      return fail(
        400,
        loginFailure({ email, error: undefined, errors: fields.errors })
      );
    }

    const requestHeaders = new Headers(request.headers);
    requestHeaders.set(
      MFA_ENROLLMENT_HEADER,
      mfaEnrollmentToken(ENV.BETTER_AUTH_SECRET)
    );

    const signed = await settle(
      async () =>
        await auth.api.signInEmail({
          asResponse: true,
          body: { email: fields.email, password },
          headers: requestHeaders,
        })
    );

    if (!signed.ok) {
      return fail(
        503,
        loginFailure({
          email,
          error: "Sign-in is unavailable. Try again later.",
          errors: undefined,
        })
      );
    }

    if (!signed.value.ok) {
      return await signInFailure(email, signed.value);
    }

    const body = await settle(async () => {
      const parsed: unknown = await signed.value.json();

      return parsed;
    });

    const decoded = body.ok
      ? Schema.decodeUnknownOption(signInBodySchema)(body.value)
      : Option.none();

    if (Option.isNone(decoded)) {
      return fail(
        401,
        loginFailure({
          email,
          error: "The email or password is not correct.",
          errors: undefined,
        })
      );
    }

    const result = decoded.value;

    if (result.twoFactorRedirect === true) {
      return await redirectToMfaChallenge({
        cookies,
        email,
        loginEmail: fields.email,
        response: signed.value,
      });
    }

    const signedUser = result.user;

    if (!signedUser) {
      return fail(
        401,
        loginFailure({
          email,
          error: "The email or password is not correct.",
          errors: undefined,
        })
      );
    }

    if (signedUser.emailVerified !== true) {
      return fail(
        403,
        loginFailure({
          email,
          error: "Verify your email, then sign in again.",
          errors: undefined,
        })
      );
    }

    const loaded = await runServerEffect(getActor({ userId: signedUser.id }));

    if (!loaded.ok || loaded.value === null) {
      return fail(
        403,
        loginFailure({
          email,
          error: "This account has no role in Catalyst.",
          errors: undefined,
        })
      );
    }

    if (loaded.value.role === "admin") {
      return await completeAdminEnrollment({
        cookies,
        email,
        password,
        responseHeaders: signed.value.headers,
        userId: signedUser.id,
      });
    }

    return fail(
      403,
      loginFailure({
        email,
        error: "Email verification is required before signing in.",
        errors: undefined,
      })
    );
  },
  completeEnrollment: async ({ cookies, request }) => {
    const formData = await request.formData();
    const code = textOf(formData, "code");
    const setup = await readEnrollmentSetup({ cookies, database: db });

    if (setup === null) {
      return fail(
        400,
        loginFailure({
          email: "",
          error:
            "Your setup session expired. Sign in again to set up your authenticator.",
          errors: undefined,
        })
      );
    }

    if (!/^\d{6}$/u.test(code)) {
      return completeEnrollmentFailure({
        email: "",
        problem: { body: { code: "INVALID_CODE" } },
        setup: setup.setup,
      });
    }

    const storedHeaders = requestHeadersFromSetCookies(setup.setup.headers);

    const verified = await settle(
      async () =>
        await auth.api.verifyTOTP({
          asResponse: true,
          body: { code },
          headers: storedHeaders,
        })
    );

    if (!verified.ok) {
      return completeEnrollmentFailure({
        email: "",
        problem: verified.error,
        setup: setup.setup,
      });
    }

    if (!verified.value.ok) {
      const parsed = await settle(async () => {
        const body: unknown = await verified.value.json();

        return body;
      });

      const decodedError = parsed.ok
        ? Schema.decodeUnknownOption(authErrorSchema)(parsed.value)
        : Option.none();

      return completeEnrollmentFailure({
        email: "",
        problem: { body: { code: Option.getOrNull(decodedError)?.code } },
        setup: setup.setup,
      });
    }

    await settle(async () => {
      await consumeEnrollmentSetup({
        cookies,
        database: db,
        token: setup.token,
      });
    });

    forwardSetCookies(cookies, verified.value.headers);

    return redirect(303, "/");
  },
} satisfies Actions;
