import {
  acceptTerms,
  getTermsStatus,
} from "@core/modules/identity/identity.public";
import { withTestDatabase } from "@core/test/harness/database";
import type { TestSuite } from "@core/test/harness/database";
import { seedMinimum } from "@core/test/harness/minimum.fixture";
import { describe, expect, it } from "vitest";

const publishedTerms = (
  version: string,
  day: number,
  needsAcceptance = true
) => ({
  body: `Synthetic Terms ${version}`,
  effectiveAt: new Date(Date.UTC(2024, 0, day)),
  needsAcceptance,
  publishedAt: new Date(Date.UTC(2024, 0, 1)),
  version,
});

const seedAccount = async ({ db }: TestSuite) => {
  const seed = await seedMinimum(db);

  return seed.adviserActor.userId;
};

describe("Terms in the identity facade", () => {
  it("records the account and accepted version once", async () => {
    await withTestDatabase(async (suite) => {
      const { db, run } = suite;
      const userId = await seedAccount(suite);
      await db.termsVersion.create({ data: publishedTerms("version-one", 1) });

      const publicStatus = await run(getTermsStatus(null));
      const before = await run(getTermsStatus(userId));
      expect(publicStatus.pending).toBeNull();
      expect(before.pending?.version).toBe("version-one");

      const input = { userId, version: "version-one" };
      await run(acceptTerms(input));
      await run(acceptTerms(input));

      const after = await run(getTermsStatus(userId));
      expect(after.pending).toBeNull();
      await expect(
        db.termsAcceptance.count({ where: { userId } })
      ).resolves.toBe(1);
      await expect(
        db.auditEvent.count({
          where: { action: "identity.terms.accept", actorId: userId },
        })
      ).resolves.toBe(1);
    });
  });

  it("does not turn a stale form into acceptance of new Terms", async () => {
    await withTestDatabase(async (suite) => {
      const { db, run } = suite;
      const userId = await seedAccount(suite);
      await db.termsVersion.createMany({
        data: [
          publishedTerms("version-one", 1),
          publishedTerms("version-two", 2),
        ],
      });

      await expect(
        run(acceptTerms({ userId, version: "version-one" }))
      ).rejects.toMatchObject({ code: "CONFLICT" });
      await expect(
        db.termsAcceptance.count({ where: { userId } })
      ).resolves.toBe(0);
      const status = await run(getTermsStatus(userId));
      expect(status.pending?.version).toBe("version-two");
    });
  });
});
