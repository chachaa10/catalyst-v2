import {
  auditForTarget,
  listAudit,
} from "@core/modules/audit/application/read-audit";
import {
  recordAuditEvent,
  recordSensitiveRead,
} from "@core/modules/audit/application/recording";
import { authorize } from "@core/modules/identity/application/authorize";
import { withTestDatabase } from "@core/test/harness/database";
import { seedMinimum } from "@core/test/harness/minimum.fixture";
import { Effect } from "effect";
import { describe, expect, it } from "vitest";

const codeOf = <A, E extends { code: string }, R>(
  effect: Effect.Effect<A, E, R>
) =>
  effect.pipe(
    Effect.match({
      onFailure: (error) => error.code,
      onSuccess: () => "allowed",
    })
  );

describe("audit module", () => {
  it("writes one row inside the caller transaction", async () => {
    await withTestDatabase(async ({ db, run }) => {
      const seed = await seedMinimum(db);

      await run(
        recordAuditEvent({
          action: "term.create",
          actorId: seed.adminActor.userId,
          actorRole: "admin",
          outcome: "done",
          reason: "  The term starts in August.  ",
          targetId: seed.termId,
          targetType: "term",
        })
      );

      const rows = await db.auditEvent.findMany({
        where: { targetId: seed.termId, targetType: "term" },
      });

      expect(rows).toHaveLength(1);
      expect(rows[0]?.outcome).toBe("done");
      expect(rows[0]?.reason).toBe("The term starts in August.");
    });
  });

  it("writes a denial row and returns a forbidden error", async () => {
    await withTestDatabase(async ({ db, run }) => {
      const seed = await seedMinimum(db);

      const outcome = await run(
        codeOf(
          authorize({
            action: "read",
            actor: seed.auditorActor,
            resource: "audit",
            targetType: "term",
          })
        )
      );

      expect(outcome).toBe("FORBIDDEN");

      const rows = await db.auditEvent.findMany({
        where: { actorId: seed.auditorActor.userId },
      });

      expect(rows).toHaveLength(1);
      expect(rows[0]?.outcome).toBe("denied");
      expect(rows[0]?.reason).toBe("no permission");
    });
  });

  it("writes a row for a sensitive read from the fixed list", async () => {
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

      const rows = await db.auditEvent.findMany({
        where: { targetType: "student" },
      });

      expect(rows).toHaveLength(1);
      expect(rows[0]?.action).toBe("student_record.read");
    });
  });

  it("reads the rows for one target and the actor name", async () => {
    await withTestDatabase(async ({ db, run }) => {
      const seed = await seedMinimum(db);

      await run(
        recordAuditEvent({
          action: "term.update",
          actorId: seed.adminActor.userId,
          actorRole: "admin",
          outcome: "done",
          targetId: seed.termId,
          targetType: "term",
        })
      );

      const rows = await run(
        auditForTarget({
          actor: seed.adminActor,
          targetId: seed.termId,
          targetType: "term",
        })
      );

      expect(rows).toHaveLength(1);
      expect(rows[0]?.actorName).toBe("Ada Admin");
    });
  });

  it("filters the trail by target type", async () => {
    await withTestDatabase(async ({ db, run }) => {
      const seed = await seedMinimum(db);

      await run(
        recordAuditEvent({
          action: "section.update",
          actorId: seed.adminActor.userId,
          actorRole: "admin",
          outcome: "done",
          targetId: seed.sectionId,
          targetType: "section",
        })
      );
      await run(
        recordAuditEvent({
          action: "term.update",
          actorId: seed.adminActor.userId,
          actorRole: "admin",
          outcome: "done",
          targetId: seed.termId,
          targetType: "term",
        })
      );

      const page = await run(
        listAudit({ actor: seed.adminActor, filter: { targetType: "term" } })
      );

      expect(page.total).toBe(1);
      expect(page.rows[0]?.targetType).toBe("term");
    });
  });
});
