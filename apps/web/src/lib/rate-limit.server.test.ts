import { describe, expect, it } from "vite-plus/test";

import { rateLimitKey, rateLimitKindFor } from "./rate-limit.server";

const request = (input: {
  action?: string;
  contentType?: string;
  method?: string;
  pathname: string;
}) => ({
  action: input.action ?? null,
  contentType: input.contentType ?? null,
  method: input.method ?? "GET",
  pathname: input.pathname,
});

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

    expect(
      paths.map((pathname) =>
        rateLimitKindFor(request({ method: "POST", pathname }))
      )
    ).toStrictEqual(paths.map(() => "auth"));
  });

  it("does not rate limit auth page loads as actions", () => {
    expect([
      rateLimitKindFor(request({ pathname: "/login" })),
      rateLimitKindFor(request({ pathname: "/forgot-password" })),
    ]).toStrictEqual([null, null]);
  });

  it("keeps API buckets and skips Better Auth routes", () => {
    expect([
      rateLimitKindFor(
        request({ method: "POST", pathname: "/api/auth/sign-in/email" })
      ),
      rateLimitKindFor(request({ method: "POST", pathname: "/api/ai/chat" })),
      rateLimitKindFor(request({ pathname: "/api/health" })),
      rateLimitKindFor(request({ method: "POST", pathname: "/student" })),
    ]).toStrictEqual([null, "ai", "api", null]);
  });

  it("classifies multipart uploads", () => {
    expect(
      rateLimitKindFor(
        request({
          contentType: "multipart/form-data; boundary=test",
          method: "POST",
          pathname: "/student/requirements/requirement-1",
        })
      )
    ).toBe("upload");
  });

  it("classifies export routes", () => {
    expect([
      rateLimitKindFor(request({ pathname: "/admin/audit/export" })),
      rateLimitKindFor(
        request({ pathname: "/admin/terms/term-1/students/export" })
      ),
      rateLimitKindFor(
        request({ pathname: "/adviser/placements/export/placements" })
      ),
      rateLimitKindFor(request({ pathname: "/auditor/reports/export" })),
      rateLimitKindFor(
        request({ pathname: "/student/records/placement-1/export" })
      ),
    ]).toStrictEqual(["export", "export", "export", "export", "export"]);
  });

  it("classifies inbox replies and adviser questions", () => {
    expect([
      rateLimitKindFor(
        request({ method: "POST", pathname: "/student/inbox/thread-1" })
      ),
      rateLimitKindFor(
        request({
          method: "POST",
          pathname: "/company-representative/inbox/thread-1",
        })
      ),
      rateLimitKindFor(
        request({ method: "POST", pathname: "/adviser/questions" })
      ),
    ]).toStrictEqual(["message", "message", "message"]);
  });

  it("classifies bulk invitation and notice resend actions", () => {
    expect([
      rateLimitKindFor(
        request({ method: "POST", pathname: "/admin/staff/invite" })
      ),
      rateLimitKindFor(
        request({ action: "resend", method: "POST", pathname: "/admin" })
      ),
      rateLimitKindFor(
        request({ action: "runJobs", method: "POST", pathname: "/admin" })
      ),
      rateLimitKindFor(
        request({
          action: "save",
          contentType: "multipart/form-data; boundary=test",
          method: "POST",
          pathname: "/admin/students/import",
        })
      ),
      rateLimitKindFor(
        request({ method: "POST", pathname: "/admin/announcements" })
      ),
    ]).toStrictEqual([
      "bulkEmail",
      "bulkEmail",
      null,
      "bulkEmail",
      "bulkEmail",
    ]);
  });
});

describe(rateLimitKey, () => {
  it("uses the user id for signed-in requests and the IP otherwise", () => {
    expect([
      rateLimitKey("api", { user: { id: "42" } }, "203.0.113.10"),
      rateLimitKey("api", null, "203.0.113.10"),
      rateLimitKey("upload", { user: { id: "42" } }, "203.0.113.10"),
    ]).toStrictEqual(["api:user:42", "api:ip:203.0.113.10", "upload:user:42"]);
  });
});
