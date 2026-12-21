import { normalizeSslMode } from "@db/connection-string";
import { describe, expect, it } from "vite-plus/test";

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

  it("keeps libpq compatibility", () => {
    const value =
      "postgresql://user:pass@db.example.test/app?uselibpqcompat=true&sslmode=require";

    expect(normalizeSslMode(value)).toBe(value);
  });

  it.each([
    "postgresql://user:pass@db.example.test/app?sslmode=verify-full",
    "postgresql://user:pass@db.example.test/app",
    "not a connection string",
  ])("keeps %s unchanged", (value) => {
    expect(normalizeSslMode(value)).toBe(value);
  });
});
