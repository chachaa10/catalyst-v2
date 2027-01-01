import type { Actor } from "@catalyst-v2/core/identity";
import { describe, expect, it } from "vite-plus/test";

import { accessForRouteId, decisionFor } from "@/lib/server/role-guard";

const actorOf = (role: Actor["role"]) =>
  ({
    assignmentId: "assignment-1",
    role,
    scopeId: null,
    scopeType: "global",
    userId: "user-1",
  }) satisfies Actor;

describe(accessForRouteId, () => {
  it("classifies admin pages and endpoints as admin private", () => {
    expect(accessForRouteId("/(admin)/admin")).toStrictEqual({
      kind: "private",
      role: "admin",
    });
    expect(accessForRouteId("/(admin)/admin/students/[id]")).toStrictEqual({
      kind: "private",
      role: "admin",
    });
  });

  it("classifies the other workspace prefixes by exact role", () => {
    expect(accessForRouteId("/student/placement")).toStrictEqual({
      kind: "private",
      role: "student",
    });
    expect(accessForRouteId("/adviser/reviews")).toStrictEqual({
      kind: "private",
      role: "adviser",
    });
    expect(accessForRouteId("/auditor/queue")).toStrictEqual({
      kind: "private",
      role: "auditor",
    });
    expect(accessForRouteId("/company-representative/postings")).toStrictEqual({
      kind: "private",
      role: "company_representative",
    });
  });

  it("classifies every role profile, security and home path as private", () => {
    const cases = [
      ["/(admin)/admin/settings/profile", { kind: "private", role: "admin" }],
      ["/(admin)/admin/settings/security", { kind: "private", role: "admin" }],
      ["/(adviser)/adviser/profile", { kind: "private", role: "adviser" }],
      ["/(adviser)/adviser/security", { kind: "private", role: "adviser" }],
      ["/(auditor)/auditor/profile", { kind: "private", role: "auditor" }],
      ["/(auditor)/auditor/security", { kind: "private", role: "auditor" }],
      [
        "/(company-representative)/company-representative/profile",
        { kind: "private", role: "company_representative" },
      ],
      [
        "/(company-representative)/company-representative/security",
        { kind: "private", role: "company_representative" },
      ],
      ["/(student)/student/profile", { kind: "private", role: "student" }],
      ["/(student)/student/security", { kind: "private", role: "student" }],
    ] as const;

    expect(cases.map(([routeId]) => accessForRouteId(routeId))).toStrictEqual(
      cases.map(([, expected]) => expected)
    );
  });

  it("fails closed for retired role route segments", () => {
    for (const routeId of [
      "/(employer)/employer",
      "/(company-manager)/company-manager",
      "/(auth)/sign-up/employer",
      "/employer",
      "/company-manager",
      "/sign-up/employer",
    ]) {
      expect(accessForRouteId(routeId)).toStrictEqual({ kind: "unknown" });
    }
  });

  it("keeps public auth, legal, root, logout and design system routes public", () => {
    for (const routeId of [
      "/",
      "/(auth)/login",
      "/(auth)/login/mfa",
      "/(auth)/forgot-password",
      "/(auth)/reset-password",
      "/(auth)/activate",
      "/(auth)/sign-up/company-representative",
      "/terms-and-conditions",
      "/terms-and-conditions/acknowledge",
      "/privacy",
      "/logout",
      "/design-system",
    ]) {
      expect(accessForRouteId(routeId)).toStrictEqual({ kind: "public" });
    }
  });

  it("treats a missing route id as unmatched so static and 404 handling stay intact", () => {
    expect(accessForRouteId(null)).toStrictEqual({ kind: "unmatched" });
    expect(accessForRouteId(undefined)).toStrictEqual({ kind: "unmatched" });
    expect(accessForRouteId("")).toStrictEqual({ kind: "unmatched" });
  });

  it("fails closed for unknown matched routes", () => {
    expect(accessForRouteId("/dashboard")).toStrictEqual({
      kind: "unknown",
    });
    expect(accessForRouteId("/api/private/thing")).toStrictEqual({
      kind: "unknown",
    });
    expect(accessForRouteId("/adminx")).toStrictEqual({ kind: "unknown" });
  });
});

describe(decisionFor, () => {
  it("allows public and unmatched routes without a session", () => {
    expect(
      decisionFor({
        access: { kind: "public" },
        actor: null,
        emailVerified: false,
        hasSession: false,
      })
    ).toStrictEqual({ kind: "allow" });
    expect(
      decisionFor({
        access: { kind: "unmatched" },
        actor: null,
        emailVerified: false,
        hasSession: false,
      })
    ).toStrictEqual({ kind: "allow" });
  });

  it("redirects anonymous private access to login", () => {
    expect(
      decisionFor({
        access: { kind: "private", role: "admin" },
        actor: null,
        emailVerified: false,
        hasSession: false,
      })
    ).toStrictEqual({ kind: "redirect", location: "/login" });
  });

  it("redirects unverified sessions to login verification", () => {
    expect(
      decisionFor({
        access: { kind: "private", role: "admin" },
        actor: actorOf("admin"),
        emailVerified: false,
        hasSession: true,
      })
    ).toStrictEqual({ kind: "redirect", location: "/login?verify=1" });
  });

  it("redirects inactive actors to login without dispatching them onward", () => {
    expect(
      decisionFor({
        access: { kind: "private", role: "admin" },
        actor: null,
        emailVerified: true,
        hasSession: true,
      })
    ).toStrictEqual({ kind: "redirect", location: "/login" });
  });

  it("forbids a wrong role and unknown routes for active verified actors", () => {
    expect(
      decisionFor({
        access: { kind: "private", role: "admin" },
        actor: actorOf("student"),
        emailVerified: true,
        hasSession: true,
      })
    ).toStrictEqual({ kind: "forbidden" });
    expect(
      decisionFor({
        access: { kind: "unknown" },
        actor: actorOf("admin"),
        emailVerified: true,
        hasSession: true,
      })
    ).toStrictEqual({ kind: "forbidden" });
  });

  it("allows an exact role match", () => {
    expect(
      decisionFor({
        access: { kind: "private", role: "admin" },
        actor: actorOf("admin"),
        emailVerified: true,
        hasSession: true,
      })
    ).toStrictEqual({ kind: "allow" });
  });
});
