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

      const attempts = await Promise.all(
        Array.from({ length: 5 }, async () => consumeRateLimit(db, key, rule))
      );

      expect(attempts.every((attempt) => attempt.allowed)).toBeTruthy();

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
        Array.from({ length: 5 }, async () =>
          acquireConcurrencySlot(db, key, { leaseMs: 300_000, max: 5 })
        )
      );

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
      const resend = async (recipientEmail: string) =>
        Effect.runPromise(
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

      await Promise.all(
        [
          "two@example.test",
          "three@example.test",
          "four@example.test",
          "five@example.test",
        ].map(async (email) =>
          expect(resend(email)).resolves.toStrictEqual({ allowed: true })
        )
      );

      await expect(resend("six@example.test")).resolves.toMatchObject({
        allowed: false,
        reason: "user",
      });
    });
  });
});
