import { describe, expect, it } from "vite-plus/test";

import { devLoginAvailable } from "./dev-login.server.ts";

describe("devLoginAvailable", () => {
  it("allows the dev server in development", () => {
    expect(devLoginAvailable(true, "development")).toBe(true);
  });

  it("rejects production builds even with a development app env", () => {
    expect(devLoginAvailable(false, "development")).toBe(false);
  });

  it("rejects test and preview app environments in dev", () => {
    expect(devLoginAvailable(true, "test")).toBe(false);
    expect(devLoginAvailable(true, "preview")).toBe(false);
    expect(devLoginAvailable(true, "production")).toBe(false);
  });
});
