import { exportAudit, recordAuditEvent } from "@catalyst-v2/core/audit";
import { Array as EffectArray } from "effect";
import { afterAll, describe, it, expect } from "vite-plus/test";

import {
  seedAdmin,
  closeTestDatabase,
  withTestDatabase,
  outcomeOf,
} from "./harness";

describe("Audit exports", () => {
  afterAll(async () => {
    await closeTestDatabase();
  });

  it("rejects rewrites and leaves the original event beside its correction", async () => {
    await withTestDatabase(async ({ db, run }) => {
      const { actor } = await seedAdmin(db);

      const original = await db.auditLog.create({
        data: {
          action: "file.read",
          entityType: "file",
          entitySlug: "synthetic",
        },
      });

      await db.$executeRaw`SAVEPOINT rewrite`;
      await expect(
        db.auditLog.update({
          where: { id: original.id },
          data: { action: "changed" },
        })
      ).rejects.toThrow(/Audit events cannot be rewritten/u);
      await db.$executeRaw`ROLLBACK TO SAVEPOINT rewrite`;
      await run(
        recordAuditEvent({
          actorId: actor.userId,
          actorRole: actor.role,
          action: "audit.correction",
          targetType: "audit",
          targetId: String(original.id),
          reason: "Correct record classification",
          outcome: "done",
        })
      );
      const rows = await db.auditLog.findMany({ orderBy: { id: "asc" } });
      expect(rows.map((row) => row.action)).toStrictEqual([
        "file.read",
        "audit.correction",
      ]);
    });
  });

  it("denies non-Admins and includes every matching row through the end date", async () => {
    await withTestDatabase(async ({ db, run }) => {
      const { actor } = await seedAdmin(db);

      const filter = {
        from: "2026-06-03",
        to: "2026-06-03",
        action: "term.restored",
      };

      const reason = "Review June access";

      const denied = await run(
        outcomeOf(
          exportAudit({ actor: { ...actor, role: "adviser" }, filter, reason })
        )
      );

      expect(denied.code).not.toBe("ok");
      await expect(
        db.auditLog.findMany({
          where: { action: "audit.export" },
          select: { newValues: true },
        })
      ).resolves.toMatchObject([{ newValues: { outcome: "denied" } }]);
      await db.auditLog.createMany({
        data: EffectArray.range(0, 101).map((index) => ({
          entityType: "academic_term",
          entitySlug: index === 0 ? "=1+1" : `row-${String(index)}`,
          action: "term.restored",
          createdAt: new Date(
            index === 101 ? "2026-06-04T00:00:00Z" : "2026-06-03T23:59:59Z"
          ),
        })),
      });
      const csv = await run(exportAudit({ actor, reason, filter }));
      expect(csv.trim().split("\r\n")).toHaveLength(102);
      expect(csv).toContain("'=1+1");
      expect(csv).not.toContain("row-101");
    });
  });

  it("rejects blank reasons and exports only matching safe columns", async () => {
    await withTestDatabase(async ({ db, run }) => {
      const { actor } = await seedAdmin(db);
      const filter = { action: "account.created", outcome: "done" };

      const denied = await run(
        outcomeOf(exportAudit({ actor, filter, reason: "  " }))
      );

      expect(denied.code).not.toBe("ok");
      await db.auditLog.createMany({
        data: ["done", "denied"].map((outcome) => ({
          entityType: "user",
          entitySlug: "synthetic",
          action: "account.created",
          reason: "private explanation",
          newValues: { outcome, path: "private evidence" },
        })),
      });

      const csv = await run(
        exportAudit({ actor, filter, reason: "Review access" })
      );

      expect(csv.trim().split("\r\n")).toHaveLength(2);
      expect(csv).toContain("account.created");
      expect(csv).not.toContain("private");
      await expect(
        db.auditLog.findMany({
          where: { action: "audit.export" },
          select: { reason: true },
        })
      ).resolves.toStrictEqual([{ reason: "Review access" }]);
    });
  });
});
