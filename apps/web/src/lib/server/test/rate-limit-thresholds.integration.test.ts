import {
  acquireConcurrencySlot,
  clearRateLimit,
  consumeRateLimit,
  readRateLimit,
  releaseConcurrencySlot,
} from "@catalyst-v2/db";
import { closeTestDatabase, withTestDatabase } from "@test/integration/harness";
import { Effect } from "effect";
import { afterAll, describe, expect, it } from "vite-plus/test";

import { consumeEmailResendLimits } from "@/lib/server/rate-limit-actions.server";

describe("rate limit thresholds", () => {
  afterAll(closeTestDatabase);

  it("reads the count without consuming and clears the bucket", async () => {
    await withTestDatabase(async ({ db }) => {
      const key = "test:rate-limit:read-clear";
      const rule = { max: 5, window: 900 };

      await consumeRateLimit(db, key, rule);
      await consumeRateLimit(db, key, rule);

      const before = await readRateLimit(db, key, rule);

      expect(before).toMatchObject({
        allowed: true,
        count: 2,
        remaining: 3,
      });

      await clearRateLimit(db, key);

      const after = await readRateLimit(db, key, rule);

      expect(after).toMatchObject({
        allowed: true,
        count: 0,
        remaining: 5,
      });
    });
  });

  it("blocks the sixth failed attempt when the maximum is five", async () => {
    await withTestDatabase(async ({ db }) => {
      const key = "test:rate-limit:five-failures";
      const rule = { max: 5, window: 900 };
      const attempts = [];

      for (let attempt = 0; attempt < 5; attempt += 1) {
        attempts.push(consumeRateLimit(db, key, rule));
      }

      const results = await Promise.all(attempts);

      expect(results.every((result) => result.allowed)).toBeTruthy();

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
      const attempts = [];

      for (let attempt = 0; attempt < 5; attempt += 1) {
        attempts.push(
          acquireConcurrencySlot(db, key, { leaseMs: 300_000, max: 5 })
        );
      }

      const slots = await Promise.all(attempts);

      expect(slots.every((slot) => slot !== null)).toBeTruthy();

      await expect(
        acquireConcurrencySlot(db, key, { leaseMs: 300_000, max: 5 })
      ).resolves.toBeNull();

      const [first] = slots;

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
      const resend = async (recipientEmail: string) => {
        const outcome = await Effect.runPromise(
          consumeEmailResendLimits({
            actorId: "test-actor",
            database: db,
            recipientEmail,
          })
        );

        return outcome;
      };

      await expect(resend("one@example.test")).resolves.toStrictEqual({
        allowed: true,
      });

      await expect(resend("one@example.test")).resolves.toMatchObject({
        allowed: false,
        reason: "recipient",
      });

      const results = await Promise.all(
        [
          "two@example.test",
          "three@example.test",
          "four@example.test",
          "five@example.test",
        ].map(resend)
      );

      expect(results.every((result) => result.allowed)).toBeTruthy();

      await expect(resend("six@example.test")).resolves.toMatchObject({
        allowed: false,
        reason: "user",
      });
    });
  });
});
