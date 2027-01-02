import type { RateLimitRule } from "@catalyst-v2/db";
import { RATE_LIMITS } from "@catalyst-v2/db";

export const betterAuthRateLimitRules = {
  "/change-email": RATE_LIMITS.changeCredentials,
  "/change-password": RATE_LIMITS.changeCredentials,
  "/email-otp/change-email": RATE_LIMITS.changeCredentials,
  "/email-otp/request-email-change": RATE_LIMITS.changeCredentials,
  "/email-otp/request-password-reset": RATE_LIMITS.emailRequest,
  "/email-otp/send-verification-otp": RATE_LIMITS.emailRequest,
  "/forget-password/*": RATE_LIMITS.emailRequest,
  "/request-password-reset": RATE_LIMITS.emailRequest,
  "/send-verification-email": RATE_LIMITS.emailRequest,
  "/sign-in/*": RATE_LIMITS.signIn,
  "/sign-up/*": RATE_LIMITS.signUp,
  "/two-factor/*": RATE_LIMITS.twoFactor,
} as const satisfies Record<string, RateLimitRule>;

export const authEmailPaths = new Set([
  "/email-otp/request-password-reset",
  "/email-otp/send-verification-otp",
  "/forget-password/email-otp",
  "/request-password-reset",
  "/send-verification-email",
]);

export const normalizedAccountKey = (email: string) =>
  email.trim().toLowerCase();

export const failedSignInKey = (email: string) =>
  `auth:signin-failure:${normalizedAccountKey(email)}`;

export const signInFailureWindowKey = (email: string) =>
  `auth:signin-failure-window:${normalizedAccountKey(email)}`;

export const authEmailKeys = (email: string) => {
  const account = normalizedAccountKey(email);

  return [
    `auth:email:minute:${account}`,
    `auth:email:hour:${account}`,
  ] as const;
};
