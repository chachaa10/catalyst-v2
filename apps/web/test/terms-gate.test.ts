import { beforeEach, describe, expect, it, vi } from "vitest";

import { termsGate } from "../src/lib/server/terms-gate.server";

const { getTermsStatus, runServerEffect } = vi.hoisted(() => ({
  getTermsStatus: vi.fn(),
  runServerEffect: vi.fn(),
}));

vi.mock("@catalyst-v2/core/identity", () => ({ getTermsStatus }));
vi.mock("../src/lib/server/effect-result.server", () => ({ runServerEffect }));

const event = {
  locals: {
    session: { user: { emailVerified: true, id: "user-1" } },
  },
  request: new Request("https://catalyst.test/student/files/any-document"),
  route: { id: "/(student)/student/files/[documentId]" },
  url: new URL("https://catalyst.test/student/files/any-document"),
} as unknown as Parameters<typeof termsGate>[0]["event"];

describe("the Terms gate HTTP outcomes", () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it("returns a 303 response to the Terms page without reporting a thrown error", async () => {
    runServerEffect.mockResolvedValue({
      ok: true,
      value: { pending: { id: "terms-1" } },
    });
    const resolve = vi.fn();

    const response = await termsGate({ event, resolve });

    expect(response.status).toBe(303);
    expect(response.headers.get("location")).toBe("/terms-and-conditions");
    expect(resolve).not.toHaveBeenCalled();
  });

  it("returns a 503 response when it cannot check Terms acceptance", async () => {
    runServerEffect.mockResolvedValue({
      error: new Error("database unavailable"),
      ok: false,
    });
    const resolve = vi.fn();

    const response = await termsGate({ event, resolve });

    expect(response.status).toBe(503);
    expect(await response.text()).toBe("Could not check Terms acceptance.");
    expect(resolve).not.toHaveBeenCalled();
  });

  it("returns an action redirect for a gated enhanced form", async () => {
    runServerEffect.mockResolvedValue({
      ok: true,
      value: { pending: { id: "terms-1" } },
    });
    const actionEvent = {
      ...event,
      request: new Request("https://catalyst.test/student/journal?/save", {
        headers: { "x-sveltekit-action": "true" },
        method: "POST",
      }),
      route: { id: "/(student)/student/journal" },
      url: new URL("https://catalyst.test/student/journal?/save"),
    } satisfies typeof event;

    const response = await termsGate({
      event: actionEvent,
      resolve: vi.fn(),
    });

    expect(response.status).toBe(200);
    expect(await response.json()).toStrictEqual({
      location: "/terms-and-conditions",
      status: 303,
      type: "redirect",
    });
  });
});
