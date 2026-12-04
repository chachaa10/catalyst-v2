import { describe, expect, it } from "vitest";

import { isOpaqueId } from "@/lib/admin/identifiers";

describe(isOpaqueId, () => {
  it("catches a seeded row id", () => {
    expect(isOpaqueId("2444b7be-995d-4b12-8e80-30af2a5b19e9")).toBeTruthy();
    expect(isOpaqueId("2444B7BE-995D-4B12-8E80-30AF2A5B19E9")).toBeTruthy();
  });

  it("catches a row id that the database generated", () => {
    expect(isOpaqueId("cjld2cjxh0000qzrmn831i7rn")).toBeTruthy();
    expect(isOpaqueId("AbC123dEf456gHi789jKl012mNo")).toBeTruthy();
  });

  it("keeps a readable segment", () => {
    expect(isOpaqueId("new")).toBeFalsy();
    expect(isOpaqueId("import")).toBeFalsy();
    expect(isOpaqueId("invite")).toBeFalsy();
    expect(isOpaqueId("2026-2027-1")).toBeFalsy();
    expect(isOpaqueId("BSIS3A")).toBeFalsy();
  });
});
