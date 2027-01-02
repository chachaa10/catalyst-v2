import {
  acquireConcurrencySlot,
  clearRateLimit,
  consumeRateLimit,
  readRateLimit,
  releaseConcurrencySlot,
} from "@catalyst-v2/db";
import { Effect } from "effect";
import { afterAll, describe, expect, it } from "vite-plus/test";

import { consumeEmailResendLimits } from "@/lib/server/rate-limit-actions.server";

import { closeTestDatabase, withTestDatabase } from "./harness";

describe("rate limit thresholds", () => {
  afterAll(closeTestDatabase);

  it("reads the count without consuming and clears the bucket", async () => {
    await withTestDatabase(async ({ db }) => {
      const key = "test:rate-limit:read-clear";
      const rule = { max: 5, window: 900 };

      await consumeRateLimit(db, key, rule);
      await consumeRateLimit(db, key, rule);

      const before = await readRateLimit(db, key, rule);

      expect(before.count).toBe(2);
      expect(before.remaining).toBe(3);
      expect(before.allowed).toBe(true);

      await clearRateLimit(db, key);

      const after = await readRateLimit(db, key, rule);

      expect(after.count).toBe(0);
      expect(after.remaining).toBe(5);
      expect(after.allowed).toBe(true);
    });
  });

  it("blocks the sixth failed attempt when the maximum is five", async () => {
    await withTestDatabase(async ({ db }) => {
      const key = "test:rate-limit:five-failures";
      const rule = { max: 5, window: 900 };

      for (let attempt = 1; attempt <= 5; attempt += 1) {
        await expect(consumeRateLimit(db, key, rule)).resolves.toMatchObject({
          allowed: true,
          count: attempt,
        });
      }

      await expect(consumeRateLimit(db, key, rule)).resolves.toMatchObject({
        allowed: false,
        count: 6,
      });

      await expect(readRateLimit(db, key, rule)).resolves.toMatchObject({
        allowed: false,
        count: 6,
      });
    });
  });

  it("limits concurrent leases and releases a slot", async () => {
    await withTestDatabase(async ({ db }) => {
      const key = "test:concurrency:user:1";
      const slots = await Promise.all(
        Array.from({ length: 5 }, () =>
          acquireConcurrencySlot(db, key, { leaseMs: 300_000, max: 5 })
        )
      );

      expect(slots.every((slot) => slot !== null)).toBe(true);

      await expect(
        acquireConcurrencySlot(db, key, { leaseMs: 300_000, max: 5 })
      ).resolves.toBeNull();

      const first = slots[0];

      if (first === null || first === undefined) {
        throw new Error("Expected first slot.");
      }

      await releaseConcurrencySlot(db, first);
      await expect(
        acquireConcurrencySlot(db, key, { leaseMs: 300_000, max: 5 })
      ).resolves.not.toBeNull();
    });
  });

  it("limits resends per recipient and per user", async () => {
    await withTestDatabase(async ({ db }) => {
      const resend = async (recipientEmail: string) =>
        await Effect.runPromise(
          consumeEmailResendLimits({
            actorId: "test-actor",
            database: db,
            recipientEmail,
          })
        );

      await expect(resend("one@example.test")).resolves.toStrictEqual({
        allowed: true,
      });

      await expect(resend("one@example.test")).resolves.toMatchObject({
        allowed: false,
        reason: "recipient",
      });

      for (const email of [
        "two@example.test",
        "three@example.test",
        "four@example.test",
        "five@example.test",
      ]) {
        await expect(resend(email)).resolves.toStrictEqual({ allowed: true });
      }

      await expect(resend("six@example.test")).resolves.toMatchObject({
        allowed: false,
        reason: "user",
      });
    });
  });
});
