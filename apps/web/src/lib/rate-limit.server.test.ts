import { describe, expect, it } from "vite-plus/test";

import { rateLimitKindFor } from "./rate-limit.server";

describe(rateLimitKindFor, () => {
  it("rate limits authentication form actions on POST", () => {
    const paths = [
      "/login",
      "/login/mfa",
      "/forgot-password",
      "/reset-password",
      "/activate",
      "/verify-email",
      "/sign-up/company-representative",
      "/terms-and-conditions/acknowledge",
    ];

    expect(paths.map((path) => rateLimitKindFor(path, "POST"))).toStrictEqual(
      paths.map(() => "auth")
    );
  });

  it("does not rate limit auth page loads as actions", () => {
    expect([
      rateLimitKindFor("/login", "GET"),
      rateLimitKindFor("/forgot-password", "GET"),
    ]).toStrictEqual([null, null]);
  });

  it("keeps API buckets and skips Better Auth routes", () => {
    expect([
      rateLimitKindFor("/api/auth/sign-in/email", "POST"),
      rateLimitKindFor("/api/ai/chat", "POST"),
      rateLimitKindFor("/api/health", "GET"),
      rateLimitKindFor("/student", "POST"),
    ]).toStrictEqual([null, "ai", "api", null]);
  });
});
