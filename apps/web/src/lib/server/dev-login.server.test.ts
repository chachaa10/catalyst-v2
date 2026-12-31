import { describe, expect, it } from "vite-plus/test";

import { devLoginAvailable } from "./dev-login.server.ts";

describe(devLoginAvailable, () => {
  it("allows the dev server in development", () => {
    expect(devLoginAvailable(true, "development")).toBeTruthy();
  });

  it("rejects production builds even with a development app env", () => {
    expect(devLoginAvailable(false, "development")).toBeFalsy();
  });

  it("rejects test and preview app environments in dev", () => {
    expect(devLoginAvailable(true, "test")).toBeFalsy();
    expect(devLoginAvailable(true, "preview")).toBeFalsy();
    expect(devLoginAvailable(true, "production")).toBeFalsy();
  });
});
