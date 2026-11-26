import { Effect } from "effect";
import { describe, expect, it } from "vitest";

import {
  endPlacement,
  movePlacement,
} from "../src/modules/placements/placements.public";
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

describe("placement move", () => {
  it("moves the placement and records both advisers", () =>
    withTestDatabase(async ({ db, run }) => {
      const seed = await seedPlacement(db);

      const outcome = await run(
        failureCode(
          movePlacement({
            actor: seed.adminActor,
            adviserId: seed.nextAdviserActor.userId,
            placementId: seed.placementId,
            reason: "  The old adviser left the school.  ",
          })
        )
      );

      expect(outcome).toBe("done");
      const row = await db.placement.findUnique({
        where: { id: seed.placementId },
      });
      expect(row?.adviserId).toBe(seed.nextAdviserActor.userId);
      const rows = await db.auditEvent.findMany({
        where: { action: "placement.move", targetId: seed.placementId },
      });
      expect(rows).toHaveLength(1);
      expect(rows[0]?.outcome).toBe("done");
      expect(rows[0]?.reason).toBe("The old adviser left the school.");
      expect(rows[0]?.metadata).toEqual({
        fromAdviserId: seed.adviserActor.userId,
        toAdviserId: seed.nextAdviserActor.userId,
      });
    }));

  it("refuses an inactive adviser and keeps the old one", () =>
    withTestDatabase(async ({ db, run }) => {
      const seed = await seedPlacement(db);

      const outcome = await run(
        failureCode(
          movePlacement({
            actor: seed.adminActor,
            adviserId: seed.inactiveAdviserActor.userId,
            placementId: seed.placementId,
            reason: "The old adviser left the school.",
          })
        )
      );

      expect(outcome).toBe("VALIDATION");
      const row = await db.placement.findUnique({
        where: { id: seed.placementId },
      });
      expect(row?.adviserId).toBe(seed.adviserActor.userId);
      const rows = await db.auditEvent.findMany({
        where: { action: "placement.move" },
      });
      expect(rows).toHaveLength(0);
    }));

  it("refuses a move on a completed placement", () =>
    withTestDatabase(async ({ db, run }) => {
      const seed = await seedPlacement(db, { status: "completed" });

      const outcome = await run(
        failureCode(
          movePlacement({
            actor: seed.adminActor,
            adviserId: seed.nextAdviserActor.userId,
            placementId: seed.placementId,
            reason: "The old adviser left the school.",
          })
        )
      );

      expect(outcome).toBe("CONFLICT");
      const row = await db.placement.findUnique({
        where: { id: seed.placementId },
      });
      expect(row?.adviserId).toBe(seed.adviserActor.userId);
    }));

  it("denies the move to a role without the grant", () =>
    withTestDatabase(async ({ db, run }) => {
      const seed = await seedPlacement(db);

      const outcome = await run(
        failureCode(
          movePlacement({
            actor: seed.auditorActor,
            adviserId: seed.nextAdviserActor.userId,
            placementId: seed.placementId,
            reason: "The old adviser left the school.",
          })
        )
      );

      expect(outcome).toBe("FORBIDDEN");
      const rows = await db.auditEvent.findMany({
        where: { actorId: seed.auditorActor.userId },
      });
      expect(rows).toHaveLength(1);
      expect(rows[0]?.outcome).toBe("denied");
      expect(rows[0]?.action).toBe("placement.move");
    }));
});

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
