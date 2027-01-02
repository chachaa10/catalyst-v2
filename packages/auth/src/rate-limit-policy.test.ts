import { RATE_LIMITS } from "@catalyst-v2/db";
import { describe, expect, it } from "vite-plus/test";

import {
  authEmailKeys,
  authEmailPaths,
  betterAuthRateLimitRules,
  failedSignInKey,
  signInFailureWindowKey,
} from "./rate-limit-policy";

describe("Better Auth rate limit policy", () => {
  it("uses the agreed per-IP rules", () => {
    expect(betterAuthRateLimitRules["/sign-in/*"]).toStrictEqual(
      RATE_LIMITS.signIn
    );
    expect(betterAuthRateLimitRules["/sign-up/*"]).toStrictEqual(
      RATE_LIMITS.signUp
    );
    expect(betterAuthRateLimitRules["/change-password"]).toStrictEqual(
      RATE_LIMITS.changeCredentials
    );
    expect(betterAuthRateLimitRules["/change-email"]).toStrictEqual(
      RATE_LIMITS.changeCredentials
    );
    expect(betterAuthRateLimitRules["/two-factor/*"]).toStrictEqual(
      RATE_LIMITS.twoFactor
    );
    expect(betterAuthRateLimitRules["/request-password-reset"]).toStrictEqual(
      RATE_LIMITS.emailRequest
    );
  });

  it("lists the email-sending paths that need per-address limits", () => {
    expect([...authEmailPaths].sort()).toStrictEqual([
      "/email-otp/request-password-reset",
      "/email-otp/send-verification-otp",
      "/forget-password/email-otp",
      "/request-password-reset",
      "/send-verification-email",
    ]);
  });

  it("normalizes account keys", () => {
    expect(failedSignInKey(" Student@Example.COM ")).toBe(
      "auth:signin-failure:student@example.com"
    );
    expect(signInFailureWindowKey("Student@Example.COM")).toBe(
      "auth:signin-failure-window:student@example.com"
    );
    expect(authEmailKeys(" Student@Example.COM ")).toStrictEqual([
      "auth:email:minute:student@example.com",
      "auth:email:hour:student@example.com",
    ]);
  });
});
