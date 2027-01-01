import type { Actor, Role } from "@catalyst-v2/core/identity";
import { error, redirect } from "@sveltejs/kit";

interface GuardUser {
  emailVerified: boolean;
}

interface GuardData<User extends GuardUser> {
  actor: Actor | null;
  user: User | null;
}

export const guardRole = <User extends GuardUser>(
  data: GuardData<User>,
  role: Role
) => {
  if (!data.user) {
    redirect(303, "/login");
  }

  if (!data.user.emailVerified) {
    redirect(303, "/login?verify=1");
  }

  if (!data.actor || data.actor.role !== role) {
    error(403, "Forbidden");
  }

  return { actor: data.actor, user: data.user };
};

const roleHome = {
  admin: "/admin",
  adviser: "/adviser",
  auditor: "/auditor",
  company_representative: "/company-representative",
  student: "/student",
} as const satisfies Record<Role, string>;

export const roleHomeFor = (role: Role) => roleHome[role];

export type RouteAccess =
  | { kind: "private"; role: Role }
  | { kind: "public" }
  | { kind: "unknown" }
  | { kind: "unmatched" };

export type AccessDecision =
  | { kind: "allow" }
  | { kind: "forbidden" }
  | { kind: "redirect"; location: string };

const publicRoutes = new Set([
  "/",
  "/design-system",
  "/files/[token]",
  "/forgot-password",
  "/login",
  "/login/agent",
  "/login/mfa",
  "/logout",
  "/privacy",
  "/reset-password",
  "/activate",
  "/api/internal/email-worker",
  "/sign-up/company-representative",
  "/terms-and-conditions",
  "/terms-and-conditions/acknowledge",
  "/verify-email",
]);

const privatePrefixes = new Map<string, Role>([
  ["admin", "admin"],
  ["adviser", "adviser"],
  ["auditor", "auditor"],
  ["company-representative", "company_representative"],
  ["student", "student"],
]);

const routeGroup = /\([^/]+\)\//gu;

export const canonicalRouteId = (routeId: string) =>
  routeId.replaceAll(routeGroup, "");

export const accessForRouteId = (routeId: string | null | undefined) => {
  if (routeId === null || routeId === undefined || routeId.length === 0) {
    return { kind: "unmatched" } as const satisfies RouteAccess;
  }

  const canonical = canonicalRouteId(routeId);

  if (publicRoutes.has(canonical)) {
    return { kind: "public" } as const satisfies RouteAccess;
  }

  const firstSegment = canonical.split("/").find(Boolean) ?? "";
  const role = privatePrefixes.get(firstSegment);

  if (role !== undefined) {
    return { kind: "private", role } as const satisfies RouteAccess;
  }

  return { kind: "unknown" } as const satisfies RouteAccess;
};

export const decisionFor = (input: {
  access: RouteAccess;
  actor: Actor | null;
  emailVerified: boolean;
  hasSession: boolean;
}) => {
  if (input.access.kind === "public" || input.access.kind === "unmatched") {
    return { kind: "allow" } as const satisfies AccessDecision;
  }

  if (!input.hasSession) {
    return {
      kind: "redirect",
      location: "/login",
    } as const satisfies AccessDecision;
  }

  if (!input.emailVerified) {
    return {
      kind: "redirect",
      location: "/login?verify=1",
    } as const satisfies AccessDecision;
  }

  if (input.actor === null) {
    return {
      kind: "redirect",
      location: "/login",
    } as const satisfies AccessDecision;
  }

  if (input.access.kind === "unknown") {
    return { kind: "forbidden" } as const satisfies AccessDecision;
  }

  if (input.actor.role !== input.access.role) {
    return { kind: "forbidden" } as const satisfies AccessDecision;
  }

  return { kind: "allow" } as const satisfies AccessDecision;
};

export const noStoreHeaders = {
  "cache-control": "private, no-store",
} as const;
