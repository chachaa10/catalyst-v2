import { consumeRateLimit, parseFullName, RATE_LIMITS } from "@catalyst-v2/db";
import type { Database } from "@catalyst-v2/db";
import { betterAuth } from "better-auth";
import { prismaAdapter } from "better-auth/adapters/prisma";
import { APIError, createAuthMiddleware } from "better-auth/api";
import { Cause, Data, Effect, Result, Schema } from "effect";

import { isPasswordValid, PASSWORD_POLICY_MESSAGE } from "./password-policy.js";

export type AuthEmailKind = "password-reset" | "verification";

export interface AuthEmailContent {
  html: string;
  subject: string;
  text: string;
}

export type RenderAuthEmail = (input: {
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

export const createAuth = (env: AuthConfig, database: Database) => {
  const { renderEmail, sendEmail } = env;

  return betterAuth({
    advanced: {
      database: {
        generateId: "serial",
      },
    },
    baseURL: env.BETTER_AUTH_URL,
    database: prismaAdapter(database, {
      provider: "postgresql",
    }),
    databaseHooks: {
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
        const inputBody: unknown = ctx.body;

        if (ctx.path === "/update-user") {
          const parsedBody = Schema.decodeUnknownResult(
            Schema.Record(Schema.String, Schema.Unknown)
          )(inputBody);

          if (Result.isSuccess(parsedBody)) {
            ctx.body = Object.fromEntries(
              Object.entries(parsedBody.success).filter(
                ([key]) => key !== "name"
              )
            );
          }

          return;
        }

        if (
          ctx.path !== "/sign-up/email" &&
          ctx.path !== "/reset-password" &&
          ctx.path !== "/change-password"
        ) {
          return;
        }

        const body = Schema.decodeUnknownResult(passwordBodySchema)(inputBody);

        const password = Result.isSuccess(body)
          ? (body.success.newPassword ?? body.success.password)
          : undefined;

        const candidate = Schema.decodeUnknownResult(Schema.String)(password);

        if (
          Result.isSuccess(candidate) &&
          !isPasswordValid(candidate.success)
        ) {
          throw new APIError("BAD_REQUEST", {
            message: PASSWORD_POLICY_MESSAGE,
          });
        }

        await Promise.resolve();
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
    plugins: [],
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
      max: RATE_LIMITS.auth.max,
      window: RATE_LIMITS.auth.window,
    },
    secret: env.BETTER_AUTH_SECRET,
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
        gender: {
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
