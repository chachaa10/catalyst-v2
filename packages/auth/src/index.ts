import { consumeRateLimit, RATE_LIMITS } from "@catalyst-v2/db";
import type { Database } from "@catalyst-v2/db";
import { betterAuth } from "better-auth";
import { prismaAdapter } from "better-auth/adapters/prisma";

export type SendEmail = (message: {
  to: string;
  subject: string;
  text: string;
}) => Promise<void>;

export interface AuthConfig {
  BETTER_AUTH_URL: string;
  BETTER_AUTH_SECRET: string;
  sendEmail?: SendEmail;
}

/**
 * Create the auth instance.
 */
export const createAuth = (env: AuthConfig, database: Database) => {
  const { sendEmail } = env;
  return betterAuth({
    baseURL: env.BETTER_AUTH_URL,
    database: prismaAdapter(database, {
      provider: "postgresql",
    }),
    emailAndPassword: {
      enabled: true,
      requireEmailVerification: Boolean(sendEmail),
      ...(sendEmail && {
        sendResetPassword: async ({ user, url }) => {
          await sendEmail({
            subject: "Reset your password",
            text: `Open this link to reset your password: ${url}`,
            to: user.email,
          });
        },
      }),
    },
    ...(sendEmail && {
      emailVerification: {
        sendOnSignUp: true,
        sendVerificationEmail: async ({ user, url }) => {
          await sendEmail({
            subject: "Verify your email",
            text: `Open this link to verify your email: ${url}`,
            to: user.email,
          });
        },
      },
    }),
    plugins: [],
    rateLimit: {
      customStorage: {
        consume: async (key, rule) => {
          try {
            const state = await consumeRateLimit(database, key, rule);
            return {
              allowed: state.allowed,
              retryAfter: state.allowed ? null : state.retryAfter,
            };
          } catch (error) {
            console.error("Rate limit storage failed", error);
            return { allowed: true, retryAfter: null };
          }
        },
      },
      max: RATE_LIMITS.auth.max,
      window: RATE_LIMITS.auth.window,
    },
    secret: env.BETTER_AUTH_SECRET,
    trustedOrigins: [env.BETTER_AUTH_URL],
  });
};

export type Session = ReturnType<typeof createAuth>["$Infer"]["Session"];
