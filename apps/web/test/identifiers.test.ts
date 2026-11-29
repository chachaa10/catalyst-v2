/**
 * The admin screens name a record by a human label, never by its row id.
 * The guard must catch both id shapes the database writes and keep a readable
 * segment readable.
 */
import { describe, expect, it } from "vitest";

import { isOpaqueId } from "../src/lib/admin/identifiers";

describe("isOpaqueId", () => {
  it("catches a seeded row id", () => {
    expect(isOpaqueId("2444b7be-995d-4b12-8e80-30af2a5b19e9")).toBe(true);
    expect(isOpaqueId("2444B7BE-995D-4B12-8E80-30AF2A5B19E9")).toBe(true);
  });

  it("catches a row id that the database generated", () => {
    expect(isOpaqueId("cjld2cjxh0000qzrmn831i7rn")).toBe(true);
    expect(isOpaqueId("AbC123dEf456gHi789jKl012mNo")).toBe(true);
  });

  it("keeps a readable segment", () => {
    expect(isOpaqueId("new")).toBe(false);
    expect(isOpaqueId("import")).toBe(false);
    expect(isOpaqueId("invite")).toBe(false);
    expect(isOpaqueId("2026-2027-1")).toBe(false);
    expect(isOpaqueId("BSIS3A")).toBe(false);
  });
});
