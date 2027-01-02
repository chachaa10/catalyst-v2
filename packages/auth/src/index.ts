import { createHmac, timingSafeEqual } from "node:crypto";

import type { Database } from "@catalyst-v2/db";
import type { RateLimitState } from "@catalyst-v2/db";
import {
  clearRateLimit,
  consumeRateLimit,
  parseFullName,
  RATE_LIMITS,
  readRateLimit,
  and,
  or,
} from "@catalyst-v2/db";
import { betterAuth } from "better-auth";
import { APIError, createAuthMiddleware } from "better-auth/api";
import { twoFactor } from "better-auth/plugins/two-factor";
import {
  DateTime,
  Cause,
  Data,
  Effect,
  Option,
  Predicate,
  Result,
  Schema,
} from "effect";

import { expiredGraduation } from "./graduate-access";
import { isPasswordValid, PASSWORD_POLICY_MESSAGE } from "./password-policy.js";
import { createPrisma8Adapter } from "./prisma8-adapter.js";
import {
  authEmailKeys,
  authEmailPaths,
  betterAuthRateLimitRules,
  failedSignInKey,
} from "./rate-limit-policy.js";

export type AuthEmailKind =
  | "password-reset"
  | "verification"
  | "two-factor-otp";

export interface AuthEmailContent {
  html: string;
  subject: string;
  text: string;
}

export type RenderAuthEmail = (input: {
  code?: string | undefined;
  kind: AuthEmailKind;
  name: string;
  to: string;
  url: string;
}) => AuthEmailContent;

class RateLimitStorageFailure extends Data.TaggedError(
  "RateLimitStorageFailure"
)<{ cause: unknown }> {}

const passwordBodySchema = Schema.Struct({
  newPassword: Schema.optional(Schema.String),
  password: Schema.optional(Schema.String),
});

const emailBodySchema = Schema.Struct({
  email: Schema.String,
});

const twoFactorMethodBodySchema = Schema.Struct({
  method: Schema.optional(Schema.String),
});

export const MFA_ENROLLMENT_HEADER = "x-catalyst-mfa-enrollment";

const MFA_SETUP_IDENTIFIER_PREFIX = "catalyst-mfa-setup:";

export const mfaEnrollmentToken = (secret: string) =>
  createHmac("sha256", secret)
    .update("catalyst-admin-totp-enrollment-v1")
    .digest("hex");

const tokensMatch = (left: string, right: string) => {
  const a = Buffer.from(left, "utf-8");
  const b = Buffer.from(right, "utf-8");

  return a.length === b.length && timingSafeEqual(a, b);
};

interface HookContext {
  context: {
    authCookies: {
      sessionToken: { name: string };
    };
    createAuthCookie: (name: string) => { name: string };
    secret: string;
  };
  getSignedCookie: (
    name: string,
    secret: string
  ) => Promise<string | false | null>;
}

interface HookUser {
  email: string;
  id: bigint;
  role: "admin" | "adviser" | "auditor" | "company_representative" | "student";
}

interface AuthHookContext extends HookContext {
  body: unknown;
  context: HookContext["context"] & { returned?: unknown };
  headers?: { get: (name: string) => string | null } | null | undefined;
  path: string;
}

type BeforeHandler = (ctx: AuthHookContext) => Promise<void> | void;

const passwordPaths = new Set([
  "/sign-up/email",
  "/reset-password",
  "/change-password",
]);

const rejectNonRoleMethod = (role: HookUser["role"], method = "totp") => {
  if (role === "admin" && method !== "totp") {
    throw new APIError("BAD_REQUEST", {
      code: "TOTP_REQUIRED",
      message: "Admin accounts must use an authenticator app.",
    });
  }

  if (role !== "admin" && method !== "otp") {
    throw new APIError("BAD_REQUEST", {
      code: "EMAIL_OTP_REQUIRED",
      message: "This account must use email verification codes.",
    });
  }
};

const rejectAdminEmailOtp = (user: HookUser | null) => {
  if (user?.role === "admin") {
    throw new APIError("BAD_REQUEST", {
      code: "TOTP_REQUIRED",
      message: "Admin accounts must use an authenticator app.",
    });
  }
};

const rejectAdminRecovery = (user: HookUser | null) => {
  if (user !== null && user.role !== "admin") {
    throw new APIError("BAD_REQUEST", {
      code: "EMAIL_OTP_REQUIRED",
      message: "This account must use email verification codes.",
    });
  }
};

const stripNameFromUpdateUser = (ctx: AuthHookContext) => {
  const inputBody = ctx.body;

  const parsedBody = Schema.decodeUnknownResult(
    Schema.Record(Schema.String, Schema.Unknown)
  )(inputBody);

  if (Result.isSuccess(parsedBody)) {
    ctx.body = Object.fromEntries(
      Object.entries(parsedBody.success).filter(([key]) => key !== "name")
    );
  }
};

const enforcePasswordPolicy = (ctx: AuthHookContext) => {
  const inputBody = ctx.body;
  const body = Schema.decodeUnknownResult(passwordBodySchema)(inputBody);

  const password = Result.isSuccess(body)
    ? (body.success.newPassword ?? body.success.password)
    : undefined;

  const candidate = Schema.decodeUnknownResult(Schema.String)(password);

  if (Result.isSuccess(candidate) && !isPasswordValid(candidate.success)) {
    throw new APIError("BAD_REQUEST", {
      message: PASSWORD_POLICY_MESSAGE,
    });
  }
};

export type SendEmail = (message: {
  html?: string;
  to: string;
  subject: string;
  text: string;
}) => Promise<void>;

export interface AuthConfig {
  BETTER_AUTH_URL: string;
  BETTER_AUTH_SECRET: string;
  renderEmail?: RenderAuthEmail;
  sendEmail?: SendEmail;
}

const sessionTokenOf = async (ctx: HookContext) => {
  const token = await ctx.getSignedCookie(
    ctx.context.authCookies.sessionToken.name,
    ctx.context.secret
  );

  return Predicate.isString(token) && token !== "" ? token : null;
};

export const createAuth = (env: AuthConfig, database: Database) => {
  const { renderEmail, sendEmail } = env;

  const blockedStudent = async (id: bigint) =>
    (await Effect.runPromise(
      DateTime.nowAsDate.pipe(
        Effect.flatMap((now) =>
          Effect.tryPromise(
            async () =>
              await database.orm.public.User.where((user) =>
                and(
                  user.id.eq(id),
                  user.role.eq("student"),
                  or(
                    user.status.in(["deactivated", "archived"]),
                    user.enrollments.some(expiredGraduation(now))
                  )
                )
              )
                .select("id")
                .first()
          )
        )
      )
    )) !== null;

  const sessionUserOf: (ctx: HookContext) => Promise<HookUser | null> = async (
    ctx
  ) => {
    const token = await sessionTokenOf(ctx);

    if (token === null) {
      return null;
    }

    const session = await database.orm.public.Session.where({ token })
      .include("user", (user) => user.select("email", "id", "role"))
      .first();

    return session?.user ?? null;
  };

  const challengeUserOf: (
    ctx: HookContext
  ) => Promise<HookUser | null> = async (ctx) => {
    const cookie = ctx.context.createAuthCookie("two_factor");
    const token = await ctx.getSignedCookie(cookie.name, ctx.context.secret);

    if (!Predicate.isString(token) || token === "") {
      return null;
    }

    const verification = await database.orm.public.Verification.where({
      identifier: token,
    })
      .orderBy((row) => row.id.desc())
      .select("expiresAt", "value")
      .first();

    if (
      verification === null ||
      verification.expiresAt.getTime() <= Date.now() ||
      !/^\d+$/u.test(verification.value)
    ) {
      return null;
    }

    return await database.orm.public.User.where({
      id: BigInt(verification.value),
    })
      .select("email", "id", "role")
      .first();
  };

  const consumeAuthLimit = async (
    key: string,
    rule: { readonly max: number; readonly window: number }
  ): Promise<RateLimitState | null> =>
    await Effect.runPromise(
      Effect.matchCause(
        Effect.tryPromise({
          catch: (error) => new RateLimitStorageFailure({ cause: error }),
          try: async () => await consumeRateLimit(database, key, rule),
        }),
        {
          onFailure: (cause) => {
            console.error("Rate limit storage failed", Cause.squash(cause));

            return null;
          },
          onSuccess: (state) => state,
        }
      )
    );

  const readAuthLimit = async (
    key: string,
    rule: { readonly max: number; readonly window: number }
  ): Promise<RateLimitState | null> =>
    await Effect.runPromise(
      Effect.matchCause(
        Effect.tryPromise({
          catch: (error) => new RateLimitStorageFailure({ cause: error }),
          try: async () => await readRateLimit(database, key, rule),
        }),
        {
          onFailure: (cause) => {
            console.error("Rate limit storage failed", Cause.squash(cause));

            return null;
          },
          onSuccess: (state) => state,
        }
      )
    );

  const clearAuthLimit = async (key: string) =>
    await Effect.runPromise(
      Effect.matchCause(
        Effect.tryPromise({
          catch: (error) => new RateLimitStorageFailure({ cause: error }),
          try: async () => await clearRateLimit(database, key),
        }),
        {
          onFailure: (cause) => {
            console.error("Rate limit storage failed", Cause.squash(cause));

            return undefined;
          },
          onSuccess: () => undefined,
        }
      )
    );

  const enforceEmailSendLimit = async (ctx: AuthHookContext) => {
    if (!authEmailPaths.has(ctx.path)) {
      return;
    }

    const body = Schema.decodeUnknownOption(emailBodySchema)(ctx.body);

    if (Option.isNone(body)) {
      return;
    }

    const [minuteKey, hourKey] = authEmailKeys(body.value.email);
    const minute = await consumeAuthLimit(
      minuteKey,
      RATE_LIMITS.emailPerRecipientMinute
    );

    if (minute !== null && !minute.allowed) {
      throw new APIError("TOO_MANY_REQUESTS", {
        message: "Too many email requests. Wait a moment and try again.",
      });
    }

    const hour = await consumeAuthLimit(
      hourKey,
      RATE_LIMITS.emailPerRecipientHour
    );

    if (hour !== null && !hour.allowed) {
      throw new APIError("TOO_MANY_REQUESTS", {
        message: "Too many email requests. Wait before trying again.",
      });
    }
  };

  const mfaUserOf = async (ctx: HookContext) => {
    const challengeUser = await challengeUserOf(ctx);

    if (challengeUser !== null) {
      return challengeUser;
    }

    return await sessionUserOf(ctx);
  };

  const assertAdminTotpEnrollment = (
    user: {
      twoFactorEnabled: boolean;
      twoFactors: readonly { verified: boolean }[];
    },
    ctx: AuthHookContext
  ) => {
    const hasTotp = user.twoFactorEnabled && user.twoFactors.length > 0;

    if (hasTotp) {
      return;
    }

    const provided = ctx.headers?.get(MFA_ENROLLMENT_HEADER) ?? "";
    const expected = mfaEnrollmentToken(env.BETTER_AUTH_SECRET);

    if (!tokensMatch(provided, expected)) {
      throw new APIError("FORBIDDEN", {
        code: "TOTP_ENROLLMENT_REQUIRED",
        message: "Set up an authenticator app before signing in.",
      });
    }
  };

  const beforeHandlers = new Map<string, BeforeHandler>([
    [
      "/get-session",
      async (ctx) => {
        const user = await sessionUserOf(ctx);

        if (user?.role === "student" && (await blockedStudent(user.id))) {
          await Effect.runPromise(
            Effect.tryPromise(
              async () =>
                await database.orm.public.Session.where({
                  userId: user.id,
                }).deleteAndCount()
            )
          );

          return;
        }

        if (user?.role !== "admin") {
          return;
        }

        const enrolled = await database.orm.public.TwoFactor.where({
          userId: user.id,
          verified: true,
        })
          .select("id")
          .first();

        const setup = await database.orm.public.Verification.where((row) =>
          and(
            row.expiresAt.gt(new Date()),
            row.identifier.like(`${MFA_SETUP_IDENTIFIER_PREFIX}%`)
          )
        )
          .select("id")
          .first();

        if (enrolled === null && setup === null) {
          const token = await sessionTokenOf(ctx);

          if (token !== null) {
            await database.orm.public.Session.where({ token }).deleteAndCount();
          }
        }
      },
    ],
    [
      "/sign-in/email",
      async (ctx) => {
        const inputBody = ctx.body;
        const body = Schema.decodeUnknownOption(emailBodySchema)(inputBody);

        if (Option.isNone(body)) {
          return;
        }

        const email = body.value.email.toLowerCase();
        const failure = await readAuthLimit(
          failedSignInKey(email),
          RATE_LIMITS.signInFailure
        );

        if (failure !== null && !failure.allowed) {
          throw new APIError("TOO_MANY_REQUESTS", {
            message: "Too many sign-in attempts. Wait a moment and try again.",
          });
        }

        const user = await database.orm.public.User.where({ email })
          .include("twoFactors", (rows) =>
            rows.where({ verified: true }).select("verified")
          )
          .first();

        if (user === null) {
          return;
        }

        if (user.role === "student" && (await blockedStudent(user.id))) {
          throw new APIError("UNAUTHORIZED", {
            message: "Invalid email or password.",
          });
        }

        if (user.role === "admin") {
          assertAdminTotpEnrollment(user, ctx);

          return;
        }

        if (sendEmail && !user.twoFactorEnabled) {
          await database.orm.public.User.where({ id: user.id }).updateFirst({
            twoFactorEnabled: true,
          });
        }
      },
    ],
    [
      "/two-factor/enable",
      async (ctx) => {
        const user = await sessionUserOf(ctx);
        const inputBody = ctx.body;

        const body = Schema.decodeUnknownOption(twoFactorMethodBodySchema)(
          inputBody
        );

        if (user !== null) {
          rejectNonRoleMethod(
            user.role,
            body._tag === "Some" ? body.value.method : undefined
          );
        }
      },
    ],
    [
      "/two-factor/disable",
      async (ctx) => {
        const user = await sessionUserOf(ctx);

        if (user !== null) {
          throw new APIError("BAD_REQUEST", {
            code: "MFA_REQUIRED",
            message: "Two-factor authentication is required for this account.",
          });
        }
      },
    ],
    [
      "/two-factor/send-otp",
      async (ctx) => {
        rejectAdminEmailOtp(await mfaUserOf(ctx));
      },
    ],
    [
      "/two-factor/verify-otp",
      async (ctx) => {
        rejectAdminEmailOtp(await mfaUserOf(ctx));
      },
    ],
    [
      "/two-factor/verify-totp",
      async (ctx) => {
        const user = await mfaUserOf(ctx);
        rejectAdminRecovery(user);
      },
    ],
    [
      "/two-factor/verify-backup-code",
      async (ctx) => {
        rejectAdminRecovery(await mfaUserOf(ctx));
      },
    ],
    [
      "/two-factor/get-totp-uri",
      async (ctx) => {
        rejectAdminRecovery(await sessionUserOf(ctx));
      },
    ],
    [
      "/two-factor/generate-backup-codes",
      async (ctx) => {
        rejectAdminRecovery(await sessionUserOf(ctx));
      },
    ],
    ["/update-user", stripNameFromUpdateUser],
  ]);

  return betterAuth({
    advanced: {
      database: {
        generateId: "serial",
      },
    },
    baseURL: env.BETTER_AUTH_URL,
    database: createPrisma8Adapter(database),
    databaseHooks: {
      session: {
        create: {
          before: async (session) => {
            if (await blockedStudent(BigInt(session.userId))) {
              return false;
            }

            return { data: session };
          },
        },
      },
      user: {
        create: {
          before: async (user) => {
            await Promise.resolve();

            const parsed = parseFullName(user.name);

            if (!parsed) {
              throw new APIError("BAD_REQUEST", {
                message: "Name is required",
              });
            }

            return {
              data: {
                ...user,
                ...parsed,
                slug: globalThis.crypto.randomUUID(),
              },
            };
          },
        },
      },
    },
    emailAndPassword: {
      enabled: true,
      maxPasswordLength: 128,
      minPasswordLength: 8,
      revokeSessionsOnPasswordReset: true,
      requireEmailVerification: Boolean(sendEmail),
      ...(sendEmail && {
        sendResetPassword: async ({ user, url }) => {
          const content = renderEmail?.({
            kind: "password-reset",
            name: user.name,
            to: user.email,
            url,
          }) ?? {
            subject: "Reset your Catalyst OJT password",
            text: `Open this link to reset your Catalyst OJT password: ${url}\n\nIf you did not request this, ignore this email.`,
          };

          await sendEmail({ ...content, to: user.email });
        },
      }),
    },
    hooks: {
      before: createAuthMiddleware(async (ctx) => {
        await enforceEmailSendLimit(ctx);

        const handler = beforeHandlers.get(ctx.path);

        if (handler !== undefined) {
          await handler(ctx);

          return;
        }

        if (passwordPaths.has(ctx.path)) {
          enforcePasswordPolicy(ctx);
        }
      }),
      after: createAuthMiddleware(async (ctx) => {
        if (ctx.path !== "/sign-in/email") {
          return;
        }

        const body = Schema.decodeUnknownOption(emailBodySchema)(ctx.body);

        if (Option.isNone(body)) {
          return;
        }

        const key = failedSignInKey(body.value.email);
        const failed = ctx.context.returned instanceof APIError;

        if (!failed) {
          await clearAuthLimit(key);

          return;
        }

        await consumeAuthLimit(key, RATE_LIMITS.signInFailure);
      }),
    },
    ...(sendEmail && {
      emailVerification: {
        sendOnSignUp: true,
        sendVerificationEmail: async ({ user, url }) => {
          const content = renderEmail?.({
            kind: "verification",
            name: user.name,
            to: user.email,
            url,
          }) ?? {
            subject: "Verify your Catalyst OJT email",
            text: `Open this link to verify your Catalyst OJT email: ${url}\n\nIf you did not create this account, ignore this email.`,
          };

          await sendEmail({ ...content, to: user.email });
        },
      },
    }),
    plugins: [
      twoFactor({
        accountLockout: {
          durationSeconds: 15 * 60,
          enabled: true,
          maxFailedAttempts: 10,
        },
        backupCodeOptions: {
          amount: 10,
          length: 10,
          storeBackupCodes: "encrypted",
        },
        issuer: "Catalyst OJT",
        ...(sendEmail && {
          otpOptions: {
            allowedAttempts: 5,
            digits: 6,
            period: 5,
            sendOTP: async ({ otp, user }) => {
              const content = renderEmail?.({
                code: otp,
                kind: "two-factor-otp",
                name: user.name,
                to: user.email,
                url: "",
              }) ?? {
                subject: "Your Catalyst OJT verification code",
                text: `Use this code to finish signing in to Catalyst OJT: ${otp}\n\nThis code expires in 5 minutes. If you did not try to sign in, change your password and contact the OJT office.`,
              };

              await sendEmail({ ...content, to: user.email });
            },
          },
        }),
        totpOptions: {
          digits: 6,
          period: 30,
        },
        trustDeviceMaxAge: 0,
        twoFactorCookieMaxAge: 10 * 60,
      }),
    ],
    rateLimit: {
      customStorage: {
        consume: async (key, rule) =>
          await Effect.runPromise(
            Effect.matchCause(
              Effect.tryPromise({
                catch: (error) => new RateLimitStorageFailure({ cause: error }),
                try: async () => await consumeRateLimit(database, key, rule),
              }),
              {
                onFailure: (cause) => {
                  console.error(
                    "Rate limit storage failed",
                    Cause.squash(cause)
                  );

                  return { allowed: true, retryAfter: null };
                },
                onSuccess: (state) => ({
                  allowed: state.allowed,
                  retryAfter: state.allowed ? null : state.retryAfter,
                }),
              }
            )
          ),
      },
      customRules: betterAuthRateLimitRules,
      max: RATE_LIMITS.auth.max,
      window: RATE_LIMITS.auth.window,
    },
    secret: env.BETTER_AUTH_SECRET,
    session: {
      freshAge: 15 * 60,
    },
    trustedOrigins: [env.BETTER_AUTH_URL],
    user: {
      additionalFields: {
        address: {
          input: false,
          required: false,
          type: "string",
        },
        archivedAt: {
          input: false,
          required: false,
          type: "date",
        },
        archivedById: {
          input: false,
          required: false,
          type: "number",
        },
        archiveReason: {
          input: false,
          required: false,
          type: "string",
        },
        birthday: {
          input: false,
          required: false,
          type: "date",
        },
        extensionName: {
          input: false,
          required: false,
          type: "string",
        },
        sex: {
          input: false,
          required: false,
          type: "string",
        },
        givenName: {
          input: false,
          required: false,
          type: "string",
        },
        middleName: {
          input: false,
          required: false,
          type: "string",
        },
        mustChangePassword: {
          defaultValue: false,
          input: false,
          required: true,
          type: "boolean",
        },
        phoneNumber: {
          input: false,
          required: false,
          type: "string",
        },
        postalCode: {
          input: false,
          required: false,
          type: "string",
        },
        slug: {
          input: false,
          required: false,
          type: "string",
        },
        status: {
          defaultValue: "pending_activation",
          input: false,
          required: true,
          type: "string",
        },
        surname: {
          input: false,
          required: false,
          type: "string",
        },
        termsPolicyId: {
          input: false,
          required: false,
          type: "number",
        },
      },
    },
  });
};

export type Session = ReturnType<typeof createAuth>["$Infer"]["Session"];
