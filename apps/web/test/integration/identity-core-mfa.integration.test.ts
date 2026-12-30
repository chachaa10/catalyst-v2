import {
  clearMfaEnrollmentSetup,
  loadMfaEnrollmentSetup,
  saveMfaEnrollmentSetup,
} from "@catalyst-v2/core/identity";
import { all } from "../orm-client";
import { afterAll, describe, expect, it } from "vite-plus/test";

import { closeTestDatabase, withTestDatabase } from "./harness";

const token = "a".repeat(64);
const identifier = `catalyst-mfa-setup:${token}`;

describe("MFA enrollment setup records", () => {
  afterAll(closeTestDatabase);

  it("stores, loads before expiry, rejects expired rows and clears the setup", async () => {
    await withTestDatabase(async ({ db, run }) => {
      const expiresAt = new Date("2030-01-01T00:10:00.000Z");

      await run(
        saveMfaEnrollmentSetup({
          encryptedValue: "encrypted-setup-payload",
          expiresAt,
          token,
        })
      );

      const stored =
        await db.orm.public.Verification.where(all()).firstOrThrow();

      const beforeExpiry = await run(
        loadMfaEnrollmentSetup({
          now: new Date("2030-01-01T00:09:59.000Z"),
          token,
        })
      );

      const expired = await run(
        loadMfaEnrollmentSetup({
          now: new Date("2030-01-01T00:10:00.000Z"),
          token,
        })
      );

      await run(clearMfaEnrollmentSetup({ token }));

      const remaining = await db.orm.public.Verification.where(all())
        .aggregate((a) => ({ total: a.count() }))
        .then((r) => r.total);

      expect({
        beforeExpiry,
        expired,
        remaining,
        stored: {
          expiresAt: stored.expiresAt.toISOString(),
          identifier: stored.identifier,
          value: stored.value,
        },
      }).toStrictEqual({
        beforeExpiry: "encrypted-setup-payload",
        expired: null,
        remaining: 0,
        stored: {
          expiresAt: expiresAt.toISOString(),
          identifier,
          value: "encrypted-setup-payload",
        },
      });
    });
  });
});
