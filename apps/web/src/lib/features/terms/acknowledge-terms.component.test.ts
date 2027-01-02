import { afterEach, describe, expect, it, vi } from "vite-plus/test";

const { acknowledgeTerms } = await import("./acknowledge-terms.ts");

describe("acknowledgeTerms", () => {
  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it("posts to the root acknowledgement endpoint", async () => {
    const fetchMock = vi.fn<
      (input: string, init?: RequestInit) => Promise<Response>
    >(async () => {
      await Promise.resolve();

      return Response.json({ ok: true, redirect: "/admin" });
    });

    vi.stubGlobal("fetch", fetchMock);

    const result = await acknowledgeTerms({ token: "hold-token" });
    const [url, init] = fetchMock.mock.calls[0] ?? [];

    expect(result).toStrictEqual({ ok: true, redirect: "/admin" });
    expect({
      method: init?.method,
      url,
    }).toStrictEqual({
      method: "POST",
      url: "/terms-and-conditions/acknowledge",
    });
  });
});
