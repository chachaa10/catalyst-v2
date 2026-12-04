import { normalizeSslMode } from "@db/connection-string";
import { describe, expect, it } from "vitest";

describe("Postgres SSL mode normalization", () => {
  it.each(["prefer", "require", "verify-ca"])(
    "rewrites sslmode=%s to verify-full",
    (mode) => {
      const url = new URL("postgresql://user:pass@db.example.test/app");
      url.searchParams.set("sslmode", mode);
      url.searchParams.set("channel_binding", "require");

      expect(normalizeSslMode(url.toString())).toBe(
        "postgresql://user:pass@db.example.test/app?sslmode=verify-full&channel_binding=require"
      );
    }
  );

  it("keeps explicit verify-full", () => {
    const value =
      "postgresql://user:pass@db.example.test/app?sslmode=verify-full";

    expect(normalizeSslMode(value)).toBe(value);
  });

  it("keeps libpq compatibility", () => {
    const value =
      "postgresql://user:pass@db.example.test/app?uselibpqcompat=true&sslmode=require";

    expect(normalizeSslMode(value)).toBe(value);
  });

  it("keeps URLs without sslmode", () => {
    const value = "postgresql://user:pass@db.example.test/app";

    expect(normalizeSslMode(value)).toBe(value);
  });

  it("keeps invalid values", () => {
    const value = "not a connection string";

    expect(normalizeSslMode(value)).toBe(value);
  });
});
