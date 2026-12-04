import { consumeRateLimit, RATE_LIMITS } from "@catalyst-v2/db";
import type { Database } from "@catalyst-v2/db";
import { betterAuth } from "better-auth";
import { prismaAdapter } from "better-auth/adapters/prisma";
import { APIError, createAuthMiddleware } from "better-auth/api";
import { Cause, Data, Effect } from "effect";
import { z } from "zod";

import { isPasswordValid, PASSWORD_POLICY_MESSAGE } from "./password-policy";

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

const passwordBodySchema = z.object({
  newPassword: z.string().optional(),
  password: z.string().optional(),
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
    baseURL: env.BETTER_AUTH_URL,
    database: prismaAdapter(database, {
      provider: "postgresql",
    }),
    emailAndPassword: {
      enabled: true,
      maxPasswordLength: 128,
      minPasswordLength: 8,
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
        if (
          ctx.path !== "/sign-up/email" &&
          ctx.path !== "/reset-password" &&
          ctx.path !== "/change-password"
        ) {
          return;
        }

        const body = passwordBodySchema.safeParse(ctx.body);

        const password = body.success
          ? (body.data.newPassword ?? body.data.password)
          : undefined;

        const candidate = z.string().safeParse(password);

        if (candidate.success && !isPasswordValid(candidate.data)) {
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
  });
};

export type Session = ReturnType<typeof createAuth>["$Infer"]["Session"];
