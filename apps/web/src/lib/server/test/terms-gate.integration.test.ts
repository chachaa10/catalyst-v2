import { randomUUID } from "node:crypto";

import { testDatabaseUrl } from "@core/test/harness/env";
import { initVarlockRuntime } from "varlock/init";
import { afterAll, beforeAll, describe, expect, it, vi } from "vitest";

const databaseUrl = testDatabaseUrl();

process.env["__VARLOCK_ENV"] = JSON.stringify({
  config: {
    BETTER_AUTH_SECRET: { value: "test-auth-secret" },
    BETTER_AUTH_URL: { value: "https://catalyst.test" },
    DATABASE_URL: { value: databaseUrl },
    DATABASE_URL_UNPOOLED: { value: databaseUrl },
  },
  settings: {},
});

initVarlockRuntime();

const { termsGate } = await import("@/lib/server/terms-gate.server");
const { db } = await import("@/services");

type GateEvent = Parameters<typeof termsGate>[0]["event"];

const version = `test-terms-${randomUUID()}`;
const userId = `test-user-${randomUUID()}`;

const isGateEvent = <T>(value: T): value is T & GateEvent =>
  typeof value === "object" &&
  value !== null &&
  "locals" in value &&
  "request" in value &&
  "route" in value;

const makeEvent = (id: string, request: Request, routeId: string) => {
  const candidate = {
    locals: {
      session: { user: { emailVerified: true, id } },
    },
    request,
    route: { id: routeId },
    url: new URL(request.url),
  };

  if (!isGateEvent(candidate)) {
    throw new Error("The Terms gate test event is invalid.");
  }

  return candidate;
};

const gatedEvent = (id: string) =>
  makeEvent(
    id,
    new Request("https://catalyst.test/student/files/any-document"),
    "/(student)/student/files/[documentId]"
  );

describe("the Terms gate HTTP outcomes", () => {
  beforeAll(async () => {
    const now = Date.now();

    await db.termsVersion.create({
      data: {
        body: "Test Terms",
        effectiveAt: new Date(now - 30_000),
        needsAcceptance: true,
        publishedAt: new Date(now - 60_000),
        version,
      },
    });
  });

  afterAll(async () => {
    await db.termsVersion.delete({ where: { version } });
    await db.$disconnect();
  });

  it("returns a 303 response to the Terms page without reporting a thrown error", async () => {
    const resolve = vi.fn<Parameters<typeof termsGate>[0]["resolve"]>();

    const response = await termsGate({
      event: gatedEvent(userId),
      resolve,
    });

    expect(response.status).toBe(303);
    expect(response.headers.get("location")).toBe("/terms-and-conditions");
    expect(resolve).not.toHaveBeenCalled();
  });

  it("returns a 503 response when it cannot check Terms acceptance", async () => {
    const resolve = vi.fn<Parameters<typeof termsGate>[0]["resolve"]>();

    const response = await termsGate({
      event: gatedEvent("bad\u0000id"),
      resolve,
    });

    expect(response.status).toBe(503);
    await expect(response.text()).resolves.toBe(
      "Could not check Terms acceptance."
    );
    expect(resolve).not.toHaveBeenCalled();
  });

  it("returns an action redirect for a gated enhanced form", async () => {
    const actionEvent = makeEvent(
      userId,
      new Request("https://catalyst.test/student/journal?/save", {
        headers: { "x-sveltekit-action": "true" },
        method: "POST",
      }),
      "/(student)/student/journal"
    );

    const response = await termsGate({
      event: actionEvent,
      resolve: vi.fn<Parameters<typeof termsGate>[0]["resolve"]>(),
    });

    expect(response.status).toBe(200);
    await expect(response.json()).resolves.toStrictEqual({
      location: "/terms-and-conditions",
      status: 303,
      type: "redirect",
    });
  });
});
