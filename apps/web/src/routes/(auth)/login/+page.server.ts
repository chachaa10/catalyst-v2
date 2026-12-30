import { createHmac } from "node:crypto";

import { MFA_ENROLLMENT_HEADER, mfaEnrollmentToken } from "@catalyst-v2/auth";
import { getActor } from "@catalyst-v2/core/identity";
import { fail, redirect } from "@sveltejs/kit";
import type { Actions, Cookies, ServerLoad } from "@sveltejs/kit";
import { symmetricDecrypt, symmetricEncrypt } from "better-auth/crypto";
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

type DevRole =
  | "admin"
  | "adviser"
  | "auditor"
  | "company_representative"
  | "student";

const DEV_ROLE_LABELS: Record<DevRole, string> = {
  admin: "Admin",
  adviser: "Adviser",
  auditor: "Auditor",
  company_representative: "Company representative",
  student: "Student",
};

const DEV_ROLE_ORDER: readonly DevRole[] = [
  "admin",
  "adviser",
  "auditor",
  "company_representative",
  "student",
];

const DEV_ACCOUNT_ORDER: readonly { role: DevRole; slug: string }[] = [
  { role: "admin", slug: "seed-admin" },
  { role: "adviser", slug: "scenario-adviser" },
  { role: "auditor", slug: "scenario-auditor" },
  { role: "company_representative", slug: "scenario-employer" },
  { role: "company_representative", slug: "scenario-employer-2" },
  { role: "company_representative", slug: "scenario-employer-3" },
  { role: "company_representative", slug: "scenario-employer-4" },
  { role: "company_representative", slug: "scenario-employer-5" },
  { role: "student", slug: "scenario-student" },
  { role: "student", slug: "scenario-student-2" },
  { role: "student", slug: "scenario-student-3" },
  { role: "student", slug: "scenario-student-4" },
  { role: "student", slug: "scenario-student-5" },
  { role: "student", slug: "scenario-student-6" },
];

const DEV_SEED_PASSWORD = "Qwert1234";
const DEV_ADMIN_TOTP_SECRET = "catalyst-dev-admin-totp-secret-01";

const DEV_ADMIN_BACKUP_CODES = [
  "DEV001-A1B2C3",
  "DEV002-D4E5F6",
  "DEV003-G7H8J9",
  "DEV004-K1L2M3",
  "DEV005-N4P5Q6",
  "DEV006-R7S8T9",
  "DEV007-U1V2W3",
  "DEV008-X4Y5Z6",
  "DEV009-A7B8C9",
  "DEV010-D1E2F3",
] as const;

const generateTotp = (secret: string, now = Date.now()) => {
  const counter = Math.floor(now / 30_000);
  const payload = Buffer.alloc(8);
  payload.writeBigUInt64BE(BigInt(counter));
  const digest = createHmac("sha1", secret).update(payload).digest();
  const offset = (digest.at(-1) ?? 0) % 16;

  const value =
    ((digest[offset] ?? 0) % 128) * 16_777_216 +
    ((digest[offset + 1] ?? 0) % 256) * 65_536 +
    ((digest[offset + 2] ?? 0) % 256) * 256 +
    (digest[offset + 3] ?? 0);

  return String(value % 1_000_000).padStart(6, "0");
};

const devLoginData = async () => {
  if (ENV.APP_ENV !== "development") {
    return null;
  }

  const users = await db.user.findMany({
    select: { email: true, name: true, role: true, slug: true },
    where: {
      archivedAt: null,
      slug: { in: DEV_ACCOUNT_ORDER.map((entry) => entry.slug) },
      status: "active",
    },
  });

  const usersBySlug = new Map(users.map((user) => [user.slug, user]));

  const accounts = DEV_ACCOUNT_ORDER.flatMap((entry) => {
    const user = usersBySlug.get(entry.slug);

    return user === undefined
      ? []
      : [
          {
            email: user.email,
            name: user.name,
            role: entry.role,
            slug: user.slug,
          },
        ];
  });

  const activeRoles = new Set(accounts.map((account) => account.role));

  return {
    accounts,
    roles: DEV_ROLE_ORDER.filter((role) => activeRoles.has(role)).map(
      (role) => ({ label: DEV_ROLE_LABELS[role], value: role })
    ),
  };
};

const twoFactorChallengeOf = (headers: Headers) => {
  for (const header of headers.getSetCookie()) {
    const [pair = ""] = header.split(";");
    const separator = pair.indexOf("=");

    if (separator === -1) {
      continue;
    }

    const name = pair.slice(0, separator).trim();

    if (!name.endsWith(".two_factor")) {
      continue;
    }

    const value = decodeURIComponent(pair.slice(separator + 1).trim());
    const [challenge] = value.split(".");

    if (challenge !== undefined && challenge.startsWith("2fa-")) {
      return challenge;
    }
  }

  return null;
};

const devEmailOtpForChallenge = async (challenge: string) => {
  const row = await db.verification.findFirst({
    select: { value: true },
    where: {
      expiresAt: { gt: new Date() },
      identifier: `2fa-otp-${challenge}`,
    },
  });

  const code = row?.value.split(":")[0] ?? "";

  return /^\d{6}$/u.test(code) ? code : null;
};

const ensureDevAdminTotp = async (userId: bigint) => {
  const existing = await db.twoFactor.findFirst({
    select: { id: true, secret: true },
    where: { userId, verified: true },
  });

  if (existing !== null) {
    const decrypted = await settle(
      async () =>
        await symmetricDecrypt({
          data: existing.secret,
          key: ENV.BETTER_AUTH_SECRET,
        })
    );

    if (decrypted.ok && decrypted.value.length > 0) {
      await db.user.update({
        data: { twoFactorEnabled: true },
        where: { id: userId },
      });

      return decrypted.value;
    }
  }

  const encrypted = await settle(async () => ({
    backupCodes: await symmetricEncrypt({
      data: JSON.stringify(DEV_ADMIN_BACKUP_CODES),
      key: ENV.BETTER_AUTH_SECRET,
    }),
    secret: await symmetricEncrypt({
      data: DEV_ADMIN_TOTP_SECRET,
      key: ENV.BETTER_AUTH_SECRET,
    }),
  }));

  if (!encrypted.ok) {
    return null;
  }

  if (existing === null) {
    await db.twoFactor.create({
      data: {
        backupCodes: encrypted.value.backupCodes,
        failedVerificationCount: 0,
        lockedUntil: null,
        secret: encrypted.value.secret,
        userId,
        verified: true,
      },
    });
  } else {
    await db.twoFactor.update({
      data: {
        backupCodes: encrypted.value.backupCodes,
        failedVerificationCount: 0,
        lockedUntil: null,
        secret: encrypted.value.secret,
        verified: true,
      },
      where: { id: existing.id },
    });
  }

  await db.user.update({
    data: { twoFactorEnabled: true },
    where: { id: userId },
  });

  return DEV_ADMIN_TOTP_SECRET;
};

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
    devLogin: await devLoginData(),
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
  devSignIn: async ({ cookies, request }) => {
    if (ENV.APP_ENV !== "development") {
      return fail(
        404,
        loginFailure({
          email: "",
          error: "Development sign-in is not available.",
          errors: undefined,
        })
      );
    }

    const formData = await request.formData();
    const slug = textOf(formData, "account");
    const allowed = DEV_ACCOUNT_ORDER.find((entry) => entry.slug === slug);

    if (allowed === undefined) {
      return fail(
        400,
        loginFailure({
          email: "",
          error: "Choose a development account.",
          errors: undefined,
        })
      );
    }

    const loadedTarget = await settle(
      async () =>
        await db.user.findUnique({
          select: { email: true, id: true, role: true },
          where: { slug },
        })
    );

    if (!loadedTarget.ok || loadedTarget.value === null) {
      return fail(
        400,
        loginFailure({
          email: "",
          error: "Run bun run db:seed to create the development accounts.",
          errors: undefined,
        })
      );
    }

    const target = loadedTarget.value;

    if (target.role !== allowed.role) {
      return fail(
        400,
        loginFailure({
          email: target.email,
          error: "The selected account role does not match the seed account.",
          errors: undefined,
        })
      );
    }

    let adminTotp: string | null = null;

    if (target.role === "admin") {
      adminTotp = await ensureDevAdminTotp(target.id);

      if (adminTotp === null) {
        return fail(
          503,
          loginFailure({
            email: target.email,
            error: "Could not prepare the development admin sign-in.",
            errors: undefined,
          })
        );
      }
    }

    const requestHeaders = new Headers({
      "user-agent":
        request.headers.get("user-agent") ??
        "Catalyst development quick sign-in",
    });

    requestHeaders.set(
      MFA_ENROLLMENT_HEADER,
      mfaEnrollmentToken(ENV.BETTER_AUTH_SECRET)
    );

    const signed = await settle(
      async () =>
        await auth.api.signInEmail({
          asResponse: true,
          body: { email: target.email, password: DEV_SEED_PASSWORD },
          headers: requestHeaders,
        })
    );

    if (!signed.ok) {
      return fail(
        503,
        loginFailure({
          email: target.email,
          error: "Development sign-in is unavailable. Try again later.",
          errors: undefined,
        })
      );
    }

    if (!signed.value.ok) {
      return fail(
        401,
        loginFailure({
          email: target.email,
          error:
            "The development seed password did not sign in. Run bun run db:seed.",
          errors: undefined,
        })
      );
    }

    const body = await settle(async () => {
      const parsed: unknown = await signed.value.json();

      return parsed;
    });

    const decoded = body.ok
      ? Schema.decodeUnknownOption(signInBodySchema)(body.value)
      : Option.none();

    const needsChallenge =
      Option.isSome(decoded) && decoded.value.twoFactorRedirect === true;

    if (!needsChallenge) {
      forwardSetCookies(cookies, signed.value.headers);

      return redirect(303, roleHomeFor(target.role));
    }

    const challengeHeaders = requestHeadersFromResponse(signed.value.headers);

    if (target.role === "admin") {
      const verified = await settle(
        async () =>
          await auth.api.verifyTOTP({
            asResponse: true,
            body: { code: generateTotp(adminTotp ?? "") },
            headers: challengeHeaders,
          })
      );

      if (!verified.ok || !verified.value.ok) {
        return fail(
          401,
          loginFailure({
            email: target.email,
            error: "Could not complete the development admin sign-in.",
            errors: undefined,
          })
        );
      }

      forwardSetCookies(cookies, verified.value.headers);

      return redirect(303, roleHomeFor(target.role));
    }

    const sent = await settle(
      async () => await auth.api.sendTwoFactorOTP({ headers: challengeHeaders })
    );

    if (!sent.ok) {
      return fail(
        503,
        loginFailure({
          email: target.email,
          error: "Could not prepare the development sign-in challenge.",
          errors: undefined,
        })
      );
    }

    const challenge = twoFactorChallengeOf(signed.value.headers);

    const code =
      challenge === null ? null : await devEmailOtpForChallenge(challenge);

    if (code === null) {
      return fail(
        503,
        loginFailure({
          email: target.email,
          error:
            "The development sign-in challenge was not created. Try again.",
          errors: undefined,
        })
      );
    }

    const verified = await settle(
      async () =>
        await auth.api.verifyTwoFactorOTP({
          asResponse: true,
          body: { code },
          headers: challengeHeaders,
        })
    );

    if (!verified.ok || !verified.value.ok) {
      return fail(
        401,
        loginFailure({
          email: target.email,
          error: "Could not complete the development sign-in challenge.",
          errors: undefined,
        })
      );
    }

    forwardSetCookies(cookies, verified.value.headers);

    return redirect(303, roleHomeFor(target.role));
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
