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
    expect({
      changeCredentials: betterAuthRateLimitRules["/change-password"],
      changeEmail: betterAuthRateLimitRules["/change-email"],
      emailRequest: betterAuthRateLimitRules["/request-password-reset"],
      signIn: betterAuthRateLimitRules["/sign-in/*"],
      signUp: betterAuthRateLimitRules["/sign-up/*"],
      twoFactor: betterAuthRateLimitRules["/two-factor/*"],
    }).toStrictEqual({
      changeCredentials: RATE_LIMITS.changeCredentials,
      changeEmail: RATE_LIMITS.changeCredentials,
      emailRequest: RATE_LIMITS.emailRequest,
      signIn: RATE_LIMITS.signIn,
      signUp: RATE_LIMITS.signUp,
      twoFactor: RATE_LIMITS.twoFactor,
    });
  });

  it("lists the email-sending paths that need per-address limits", () => {
    expect([...authEmailPaths].toSorted()).toStrictEqual([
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
