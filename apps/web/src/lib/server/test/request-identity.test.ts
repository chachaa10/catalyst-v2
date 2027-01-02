import { setTimeout as sleep } from "node:timers/promises";

import type { Actor, TermsAcknowledgement } from "@catalyst-v2/core/identity";
import { describe, expect, it, vi } from "vite-plus/test";

import { settle } from "#lib/settle.ts";

interface Harness {
  readonly actorPlans: Map<string, string[]>;
  readonly calls: string[];
  readonly delays: Map<string, number>;
  readonly termsPlans: Map<string, string[]>;
}

const harness = vi.hoisted<Harness>(() => ({
  actorPlans: new Map(),
  calls: [],
  delays: new Map(),
  termsPlans: new Map(),
}));

interface MockEffect {
  readonly input?: { readonly userId: string };
  readonly kind: "actor" | "terms";
  readonly userId?: string | null;
}

const identityPath = "@catalyst-v2/core/identity";
const effectResultPath = "@/lib/server/effect-result.server";

const mockActorEffect = async (effect: MockEffect) => {
  const userId = effect.input?.userId ?? "";
  const key = `actor:${userId}`;
  harness.calls.push(key);
  const delay = harness.delays.get(key);

  if (delay !== undefined) {
    await sleep(delay);
  }

  const plan = harness.actorPlans.get(userId)?.shift();

  if (plan === "fail") {
    return {
      error: new Error(`actor failed for ${userId}`),
      ok: false as const,
    };
  }

  if (plan === "null") {
    return { ok: true as const, value: null };
  }

  const actor: Actor = {
    assignmentId: `assignment-${userId}`,
    grants: [],
    role: "student",
    scopeId: null,
    scopeType: "global",
    userId,
  };

  return { ok: true as const, value: actor };
};

const mockTermsEffect = async (effect: MockEffect) => {
  const key = `terms:${effect.userId === null ? "anonymous" : effect.userId}`;
  harness.calls.push(key);
  const delay = harness.delays.get(key);

  if (delay !== undefined) {
    await sleep(delay);
  }

  const plan = harness.termsPlans.get(String(effect.userId))?.shift();

  if (plan === "fail") {
    return { error: new Error("terms failed"), ok: false as const };
  }

  const acknowledgement: TermsAcknowledgement = {
    copy: {
      body: null,
      sections: [],
      summary: "summary",
      title: "title",
      updated: "2027-01-01",
      version: "1",
    },
    hold: null,
    passes: true,
  };

  return { ok: true as const, value: acknowledgement };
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
  runServerEffect: async (effect: MockEffect) => {
    await Promise.resolve();

    if (effect.kind === "actor") {
      return await mockActorEffect(effect);
    }

    return await mockTermsEffect(effect);
  },
}));

const {
  invalidateRequestTerms,
  loadRequestActor,
  loadRequestTerms,
  resolveRequestSession,
  withRequestIdentity,
} = await import("@/lib/server/request-identity.server.ts");

const sessionOf = (name: string) => {
  const timestamp = new Date("2027-01-01T00:00:00.000Z");

  const session: NonNullable<App.Locals["session"]> = {
    session: {
      createdAt: timestamp,
      expiresAt: new Date("2027-02-01T00:00:00.000Z"),
      id: `session-${name}`,
      token: `token-${name}`,
      updatedAt: timestamp,
      userId: `user-${name}`,
    },
    user: {
      createdAt: timestamp,
      email: `${name}@example.test`,
      emailVerified: true,
      id: `user-${name}`,
      mustChangePassword: false,
      name: `User ${name}`,
      status: "active",
      twoFactorEnabled: false,
      updatedAt: timestamp,
    },
  };

  return session;
};

const sessionIdOf = (session: App.Locals["session"]) =>
  session?.session.id ?? null;

const reset = () => {
  harness.actorPlans.clear();
  harness.calls.length = 0;
  harness.delays.clear();
  harness.termsPlans.clear();
};

const loadRequestIdentity = async () =>
  await withRequestIdentity(async () => {
    const [actor, terms] = await Promise.all([
      loadRequestActor("10"),
      loadRequestTerms("10"),
    ]);

    return { actor, terms };
  });

describe("request-scoped identity reuse", () => {
  it("shares a session lookup within one request and isolates requests", async () => {
    reset();

    const headers = new Headers({ cookie: "better-auth.session_token=one" });
    let loads = 0;
    let otherLoads = 0;

    const first = await withRequestIdentity(async () => {
      const [left, right] = await Promise.all([
        resolveRequestSession(headers, async () => {
          loads += 1;
          await sleep(10);

          return sessionOf("first");
        }),
        resolveRequestSession(headers, async () => {
          await sleep(1);

          return sessionOf("other");
        }),
      ]);

      return { left, right };
    });

    const second = await withRequestIdentity(
      async () =>
        await resolveRequestSession(headers, async () => {
          otherLoads += 1;
          await sleep(1);

          return sessionOf("second");
        })
    );

    expect({
      left: sessionIdOf(first.left),
      loads,
      otherLoads,
      rightSameAsLeft: first.right === first.left,
      second: sessionIdOf(second),
      secondDiffers: second !== first.left,
    }).toStrictEqual({
      left: "session-first",
      loads: 1,
      otherLoads: 1,
      rightSameAsLeft: true,
      second: "session-second",
      secondDiffers: true,
    });
  });

  it("does not cache a failed session lookup and retries live", async () => {
    reset();

    const headers = new Headers({ cookie: "better-auth.session_token=retry" });
    let loads = 0;

    const result = await withRequestIdentity(async () => {
      const failed = await settle(
        async () =>
          await resolveRequestSession(headers, async () => {
            loads += 1;
            await sleep(1);
            throw new Error("session database down");
          })
      );

      const recovered = await resolveRequestSession(headers, async () => {
        loads += 1;
        await sleep(1);

        return sessionOf("recovered");
      });

      return { failed, recovered };
    });

    expect({
      failedOk: result.failed.ok,
      loads,
      recovered: sessionIdOf(result.recovered),
    }).toStrictEqual({
      failedOk: false,
      loads: 2,
      recovered: "session-recovered",
    });
  });

  it("loads an actor once per request for the same user", async () => {
    reset();

    const result = await withRequestIdentity(async () => {
      const [left, right] = await Promise.all([
        loadRequestActor("10"),
        loadRequestActor("10"),
      ]);

      const otherUser = await loadRequestActor("11");

      return { left, otherUser, right };
    });

    expect({
      calls: harness.calls,
      leftId: result.left.ok ? result.left.value?.userId : null,
      leftSameAsRight: result.left === result.right,
      otherId: result.otherUser.ok ? result.otherUser.value?.userId : null,
    }).toStrictEqual({
      calls: ["actor:10", "actor:11"],
      leftId: "10",
      leftSameAsRight: true,
      otherId: "11",
    });
  });

  it("caches a successful missing actor but retries actor failure", async () => {
    reset();
    harness.actorPlans.set("42", ["fail", "null"]);

    const first = await withRequestIdentity(async () => {
      const failed = await loadRequestActor("42");
      const missing = await loadRequestActor("42");
      const cached = await loadRequestActor("42");

      return { cached, failed, missing };
    });

    let failedMessage = "non-error";

    if (first.failed.ok) {
      failedMessage = "unexpected success";
    } else if (first.failed.error instanceof Error) {
      failedMessage = first.failed.error.message;
    }

    expect({
      cachedSameAsMissing: first.cached === first.missing,
      calls: harness.calls,
      failedMessage,
      failedOk: first.failed.ok,
      missing: first.missing.ok ? first.missing.value : "failed",
    }).toStrictEqual({
      cachedSameAsMissing: true,
      calls: ["actor:42", "actor:42"],
      failedMessage: "actor failed for 42",
      failedOk: false,
      missing: null,
    });
  });

  it("keeps actor and terms caches isolated between concurrent requests", async () => {
    reset();
    harness.delays.set("actor:10", 15);
    harness.delays.set("terms:10", 15);

    const [first, second] = await Promise.all([
      loadRequestIdentity(),
      loadRequestIdentity(),
    ]);

    expect({
      actorCalls: harness.calls.filter((call) => call === "actor:10").length,
      actorDistinct: first.actor !== second.actor,
      actorIds: [
        first.actor.ok ? first.actor.value?.userId : null,
        second.actor.ok ? second.actor.value?.userId : null,
      ],
      termsCalls: harness.calls.filter((call) => call === "terms:10").length,
      termsDistinct: first.terms !== second.terms,
    }).toStrictEqual({
      actorCalls: 2,
      actorDistinct: true,
      actorIds: ["10", "10"],
      termsCalls: 2,
      termsDistinct: true,
    });
  });

  it("loads terms once per request, retries failures, and invalidates after acceptance", async () => {
    reset();
    harness.termsPlans.set("7", ["fail"]);

    const result = await withRequestIdentity(async () => {
      const failed = await loadRequestTerms("7");

      const [left, right] = await Promise.all([
        loadRequestTerms("7"),
        loadRequestTerms("7"),
      ]);

      invalidateRequestTerms("7");

      const fresh = await loadRequestTerms("7");

      return { failed, fresh, left, right };
    });

    expect({
      calls: harness.calls,
      failedOk: result.failed.ok,
      freshDiffers: result.fresh !== result.left,
      freshOk: result.fresh.ok,
      leftSameAsRight: result.left === result.right,
    }).toStrictEqual({
      calls: ["terms:7", "terms:7", "terms:7"],
      failedOk: false,
      freshDiffers: true,
      freshOk: true,
      leftSameAsRight: true,
    });
  });

  it("falls back to live lookups outside a request context", async () => {
    reset();

    const firstActor = await loadRequestActor("5");
    const secondActor = await loadRequestActor("5");
    const firstTerms = await loadRequestTerms("5");
    const secondTerms = await loadRequestTerms("5");

    let sessionLoads = 0;
    const headers = new Headers();

    await resolveRequestSession(headers, async () => {
      sessionLoads += 1;
      await sleep(1);

      return sessionOf("live");
    });
    await resolveRequestSession(headers, async () => {
      sessionLoads += 1;
      await sleep(1);

      return sessionOf("live");
    });

    expect({
      actorDiffers: firstActor !== secondActor,
      calls: harness.calls,
      sessionLoads,
      termsDiffers: firstTerms !== secondTerms,
    }).toStrictEqual({
      actorDiffers: true,
      calls: ["actor:5", "actor:5", "terms:5", "terms:5"],
      sessionLoads: 2,
      termsDiffers: true,
    });
  });
});
