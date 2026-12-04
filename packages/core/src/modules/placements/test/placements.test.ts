import { endPlacement } from "@core/modules/placements/placements.public";
import { withTestDatabase } from "@core/test/harness/database";
import { seedPlacement } from "@core/test/harness/placements.fixture";
import { Effect } from "effect";
import { describe, expect, it } from "vitest";

const failureCode = <A, E extends { code: string }, R>(
  effect: Effect.Effect<A, E, R>
) =>
  effect.pipe(
    Effect.match({
      onFailure: (error) => error.code,
      onSuccess: () => "done",
    })
  );

describe("placement end", () => {
  it("ends the placement on the effective date with the reason", async () => {
    await withTestDatabase(async ({ db, run }) => {
      const seed = await seedPlacement(db);

      const outcome = await run(
        failureCode(
          endPlacement({
            actor: seed.adminActor,
            effectiveDate: "2026-10-15",
            placementId: seed.placementId,
            reason: "The company stopped the site work.",
          })
        )
      );

      expect(outcome).toBe("done");

      const row = await db.placement.findUnique({
        where: { id: seed.placementId },
      });

      expect({
        endedAt: row?.endedAt?.toISOString(),
        endedById: row?.endedById,
        endedReason: row?.endedReason,
        status: row?.status,
      }).toStrictEqual({
        endedAt: "2026-10-15T00:00:00.000Z",
        endedById: seed.adminActor.userId,
        endedReason: "The company stopped the site work.",
        status: "ended",
      });

      const rows = await db.auditEvent.findMany({
        where: { action: "placement.end", targetId: seed.placementId },
      });

      expect({
        count: rows.length,
        outcome: rows[0]?.outcome,
        reason: rows[0]?.reason,
      }).toStrictEqual({
        count: 1,
        outcome: "done",
        reason: "The company stopped the site work.",
      });
    });
  });

  it("refuses a second end on the ended placement", async () => {
    await withTestDatabase(async ({ db, run }) => {
      const seed = await seedPlacement(db);

      await run(
        endPlacement({
          actor: seed.adminActor,
          effectiveDate: "2026-10-15",
          placementId: seed.placementId,
          reason: "The company stopped the site work.",
        })
      );

      const outcome = await run(
        failureCode(
          endPlacement({
            actor: seed.adminActor,
            effectiveDate: "2026-10-16",
            placementId: seed.placementId,
            reason: "The company stopped the site work.",
          })
        )
      );

      expect(outcome).toBe("CONFLICT");

      const rows = await db.auditEvent.findMany({
        where: { action: "placement.end" },
      });

      expect(rows).toHaveLength(1);
    });
  });

  it("refuses an end with no effective date", async () => {
    await withTestDatabase(async ({ db, run }) => {
      const seed = await seedPlacement(db);

      const outcome = await run(
        failureCode(
          endPlacement({
            actor: seed.adminActor,
            effectiveDate: "",
            placementId: seed.placementId,
            reason: "The company stopped the site work.",
          })
        )
      );

      expect(outcome).toBe("VALIDATION");

      const row = await db.placement.findUnique({
        where: { id: seed.placementId },
      });

      expect(row?.status).toBe("active");
    });
  });
});
