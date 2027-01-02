import type { Actor, Role } from "@catalyst-v2/core/identity";
import { createRequestLogger } from "evlog";
import { describe, expect, it, vi } from "vite-plus/test";

import { testTracing } from "#lib/server/test/tracing.ts";

interface Harness {
  actorCalls: string[];
  actorFailed: boolean;
  getSessionCalls: number;
  role: Role;
  sessionUserId: string;
}

const harness = vi.hoisted<Harness>(() => ({
  actorCalls: [],
  actorFailed: false,
  getSessionCalls: 0,
  role: "student",
  sessionUserId: "10",
}));

const sessionOf = (userId: string) => {
  const timestamp = new Date("2027-01-01T00:00:00.000Z");

  const session: NonNullable<App.Locals["session"]> = {
    session: {
      createdAt: timestamp,
      expiresAt: new Date("2027-02-01T00:00:00.000Z"),
      id: `session-${userId}`,
      token: `token-${userId}`,
      updatedAt: timestamp,
      userId,
    },
    user: {
      createdAt: timestamp,
      email: `user-${userId}@example.test`,
      emailVerified: true,
      id: userId,
      mustChangePassword: false,
      name: `User ${userId}`,
      status: "active",
      twoFactorEnabled: false,
      updatedAt: timestamp,
    },
  };

  return session;
};

const identityPath = "@catalyst-v2/core/identity";
const effectResultPath = "@/lib/server/effect-result.server";
const servicesPath = "@/services";

const mockActorEffect = async (effect: {
  readonly input?: { readonly userId: string };
  readonly kind: "actor" | "terms";
}) => {
  await Promise.resolve();

  if (effect.kind !== "actor") {
    return { ok: true as const, value: { hold: null, passes: true } };
  }

  const userId = effect.input?.userId ?? "";
  harness.actorCalls.push(`actor:${userId}`);

  if (harness.actorFailed) {
    return {
      error: new Error("actor database down"),
      ok: false as const,
    };
  }

  const actor: Actor = {
    assignmentId: `assignment-${userId}`,
    grants: [],
    role: harness.role,
    scopeId: null,
    scopeType: "global",
    userId,
  };

  return { ok: true as const, value: actor };
};

vi.doMock(import(identityPath), () => ({
  getActor: (input: { readonly userId: string }) => ({
    input,
    kind: "actor" as const,
  }),
  termsAcknowledgement: (userId: string | null) => ({
    kind: "terms" as const,
    userId,
  }),
}));

vi.doMock(import(effectResultPath), () => ({
  runServerEffect: mockActorEffect,
}));

vi.doMock(import(servicesPath), () => ({
  auth: {
    api: {
      getSession: async () => {
        await Promise.resolve();
        harness.getSessionCalls += 1;

        return sessionOf(harness.sessionUserId);
      },
    },
  },
  db: {},
}));

const { loadAdminActor } = await import("@/lib/server/admin-actor.ts");

const { withRequestIdentity } =
  await import("@/lib/server/request-identity.server.ts");

const { loadRoleHome } =
  await import("@/lib/features/role-home/role-home.server.ts");

const { workspaceGuard } =
  await import("@/lib/server/workspace-guard.server.ts");

const reset = (role: Role, userId: string) => {
  harness.actorCalls.length = 0;
  harness.actorFailed = false;
  harness.getSessionCalls = 0;
  harness.role = role;
  harness.sessionUserId = userId;
};

const guardEvent = (session: NonNullable<App.Locals["session"]>) => {
  const url = new URL("http://localhost/student");

  const event: Parameters<typeof workspaceGuard>[0]["event"] = {
    cookies: {
      delete() {},
      get: () => "",
      getAll: () => [],
      parse: () => ({ name: "", value: "" }),
      serialize: () => "",
      set() {},
    },
    fetch: globalThis.fetch,
    getClientAddress: () => "127.0.0.1",
    isDataRequest: false,
    isRemoteRequest: false,
    isSubRequest: false,
    locals: { log: createRequestLogger(), session, termsHold: null },
    params: {},
    platform: undefined,
    request: new Request(url),
    route: { id: "/(student)/student" },
    setHeaders: () => {},
    tracing: testTracing,
    url,
  };

  return event;
};

describe("request identity consumers", () => {
  it("reuses session and actor across admin helpers in one request", async () => {
    reset("admin", "1");

    const headers = new Headers({
      cookie: "better-auth.session_token=admin-token",
    });

    const firstRequest = await withRequestIdentity(async () => {
      const [left, right] = await Promise.all([
        loadAdminActor(headers),
        loadAdminActor(headers),
      ]);

      return { left, right };
    });

    expect({
      actorCalls: harness.actorCalls,
      actorSame: firstRequest.left.actor === firstRequest.right.actor,
      getSessionCalls: harness.getSessionCalls,
      sessionSame: firstRequest.left.session === firstRequest.right.session,
    }).toStrictEqual({
      actorCalls: ["actor:1"],
      actorSame: true,
      getSessionCalls: 1,
      sessionSame: true,
    });
  });

  it("refreshes admin identity on the next request", async () => {
    reset("admin", "1");
    const session = sessionOf("1");

    const headers = new Headers({
      cookie: "better-auth.session_token=admin-token",
    });

    const first = await withRequestIdentity(
      async () => await loadAdminActor(headers)
    );

    const second = await withRequestIdentity(
      async () => await loadAdminActor(headers)
    );

    expect({
      actorCalls: harness.actorCalls,
      actorDiffers: second.actor !== first.actor,
      getSessionCalls: harness.getSessionCalls,
      sessionId: session.session.id,
    }).toStrictEqual({
      actorCalls: ["actor:1", "actor:1"],
      actorDiffers: true,
      getSessionCalls: 2,
      sessionId: "session-1",
    });
  });

  it("reuses the workspace guard actor inside role home", async () => {
    reset("student", "10");
    const session = sessionOf("10");

    const firstRequest = await withRequestIdentity(async () => {
      const response = await workspaceGuard({
        event: guardEvent(session),
        resolve: async () => {
          await Promise.resolve();

          return new Response("student page");
        },
      });

      const home = await loadRoleHome(session, "student");

      return { home, text: await response.text() };
    });

    await withRequestIdentity(
      async () => await loadRoleHome(session, "student")
    );

    expect({
      actorCalls: harness.actorCalls,
      homeUserId: firstRequest.home.actor.userId,
      text: firstRequest.text,
    }).toStrictEqual({
      actorCalls: ["actor:10", "actor:10"],
      homeUserId: "10",
      text: "student page",
    });
  });

  it("falls back to live session and actor lookup outside request context", async () => {
    reset("admin", "1");

    const headers = new Headers({
      cookie: "better-auth.session_token=admin-token",
    });

    const first = await loadAdminActor(headers);
    const second = await loadAdminActor(headers);

    expect({
      actorCalls: harness.actorCalls,
      actorDiffers: first.actor !== second.actor,
      getSessionCalls: harness.getSessionCalls,
    }).toStrictEqual({
      actorCalls: ["actor:1", "actor:1"],
      actorDiffers: true,
      getSessionCalls: 2,
    });
  });

  it("surfaces actor lookup failure in admin actor load", async () => {
    reset("admin", "1");
    harness.actorFailed = true;

    const headers = new Headers({
      cookie: "better-auth.session_token=admin-token",
    });

    await expect(
      withRequestIdentity(async () => await loadAdminActor(headers))
    ).rejects.toThrow("actor database down");
  });
});
