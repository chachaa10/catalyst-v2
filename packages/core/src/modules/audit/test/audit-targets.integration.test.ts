import {
  auditTargetTypes,
  listAudit,
  recordAuditEvent,
  recordSensitiveRead,
} from "@catalyst-v2/core/audit";
import { withTestDatabase } from "@core/test/harness/database";
import { seedMinimum } from "@core/test/harness/minimum.fixture";
import { Effect } from "effect";
import { describe, expect, it } from "vitest";

describe("audit target filter", () => {
  it("filters the trail by every target type", async () => {
    await withTestDatabase(async ({ db, run }) => {
      const seed = await seedMinimum(db);

      await run(
        Effect.forEach(
          auditTargetTypes,
          (targetType) =>
            recordAuditEvent({
              action: `${targetType}.change`,
              actorId: seed.adminActor.userId,
              actorRole: "admin",
              outcome: "done",
              targetId: `target-${targetType}`,
              targetType,
            }),
          { concurrency: 1 }
        )
      );

      const pages = await run(
        Effect.forEach(
          auditTargetTypes,
          (targetType) =>
            listAudit({
              actor: seed.adminActor,
              filter: { targetType },
            }).pipe(Effect.map((page) => ({ page, targetType }))),
          { concurrency: 1 }
        )
      );

      expect(pages).toHaveLength(auditTargetTypes.length);

      for (const { page, targetType } of pages) {
        expect(page.rows.length).toBeGreaterThan(0);
        expect(page.rows.map((row) => row.targetId)).toContain(
          `target-${targetType}`
        );

        for (const row of page.rows) {
          expect(row.targetType).toBe(targetType);
        }
      }
    });
  });

  it("opens the trail of one record with the target filter", async () => {
    await withTestDatabase(async ({ db, run }) => {
      const seed = await seedMinimum(db);

      await run(
        Effect.forEach(
          ["placement-1", "placement-2"],
          (targetId) =>
            recordAuditEvent({
              action: "placement.end",
              actorId: seed.adminActor.userId,
              actorRole: "admin",
              outcome: "done",
              reason: "The company stopped the site work.",
              targetId,
              targetType: "placement",
            }),
          { concurrency: 1 }
        )
      );

      const page = await run(
        listAudit({
          actor: seed.adminActor,
          filter: { targetId: "placement-1", targetType: "placement" },
        })
      );

      expect(page.total).toBe(1);
      expect(page.rows[0]?.targetId).toBe("placement-1");
      expect(page.rows[0]?.reason).toBe("The company stopped the site work.");
      expect(page.rows[0]?.actorName).toBe("Ada Admin");
    });
  });

  it("shows a sensitive read row with no reason", async () => {
    await withTestDatabase(async ({ db, run }) => {
      const seed = await seedMinimum(db);

      await run(
        recordSensitiveRead({
          actor: seed.adminActor,
          read: "student_record",
          targetId: "student-1",
          targetType: "student",
        })
      );

      const page = await run(
        listAudit({
          actor: seed.adminActor,
          filter: { targetType: "student" },
        })
      );

      expect(page.total).toBe(1);
      expect(page.rows[0]?.action).toBe("student_record.read");
      expect(page.rows[0]?.outcome).toBe("done");
      expect(page.rows[0]?.reason).toBeNull();
      expect(page.rows[0]?.metadata).toStrictEqual({ read: "student_record" });
    });
  });

  it("denies the trail to a role without the grant", async () => {
    await withTestDatabase(async ({ db, run }) => {
      const seed = await seedMinimum(db);

      const outcome = await run(
        listAudit({
          actor: seed.auditorActor,
          filter: { targetType: "term" },
        }).pipe(
          Effect.match({
            onFailure: (error) => error.code,
            onSuccess: () => "read",
          })
        )
      );

      expect(outcome).toBe("FORBIDDEN");

      const rows = await db.auditEvent.findMany({
        where: { actorId: seed.auditorActor.userId },
      });

      expect(rows).toHaveLength(1);
      expect(rows[0]?.outcome).toBe("denied");
      expect(rows[0]?.targetType).toBe("term");
    });
  });

  it("pages the trail and keeps the filter", async () => {
    await withTestDatabase(async ({ db, run }) => {
      const seed = await seedMinimum(db);

      await run(
        Effect.forEach(
          [1, 2, 3],
          (index) =>
            recordAuditEvent({
              action: "term.update",
              actorId: seed.adminActor.userId,
              actorRole: "admin",
              outcome: "done",
              targetId: `term-${index}`,
              targetType: "term",
            }),
          { concurrency: 1 }
        )
      );

      const first = await run(
        listAudit({
          actor: seed.adminActor,
          filter: { targetType: "term" },
          limit: 2,
          page: 1,
        })
      );

      const second = await run(
        listAudit({
          actor: seed.adminActor,
          filter: { targetType: "term" },
          limit: 2,
          page: 2,
        })
      );

      expect(first.total).toBe(3);
      expect(first.rows).toHaveLength(2);
      expect(second.rows).toHaveLength(1);
    });
  });
});
