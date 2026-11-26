import { Effect } from "effect";
import { describe, expect, it } from "vitest";

import { endPlacement } from "../src/modules/placements/placements.public";
import { withTestDatabase } from "./harness/database";
import { seedPlacement } from "./harness/placements-fixtures";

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
  it("ends the placement on the effective date with the reason", () =>
    withTestDatabase(async ({ db, run }) => {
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
      expect(row?.status).toBe("ended");
      expect(row?.endedAt?.toISOString()).toBe("2026-10-15T00:00:00.000Z");
      expect(row?.endedReason).toBe("The company stopped the site work.");
      expect(row?.endedById).toBe(seed.adminActor.userId);
      const rows = await db.auditEvent.findMany({
        where: { action: "placement.end", targetId: seed.placementId },
      });
      expect(rows).toHaveLength(1);
      expect(rows[0]?.outcome).toBe("done");
      expect(rows[0]?.reason).toBe("The company stopped the site work.");
    }));

  it("refuses a second end on the ended placement", () =>
    withTestDatabase(async ({ db, run }) => {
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
    }));

  it("refuses an end with no effective date", () =>
    withTestDatabase(async ({ db, run }) => {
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
    }));
});
