import { listArchive, restoreArchive } from "@catalyst-v2/core/reporting";
import { afterAll, describe, it, expect } from "vite-plus/test";

import {
  closeTestDatabase,
  seedAdmin,
  withTestDatabase,
  outcomeOf,
} from "./harness";

describe("Admin Archive", () => {
  afterAll(async () => {
    await closeTestDatabase();
  });

  it("limits account searches and restores announcements as drafts without resending", async () => {
    await withTestDatabase(async ({ db, run }) => {
      const { actor, institutionId } = await seedAdmin(db);
      const archivedAt = new Date("2026-04-03T12:00:00Z");

      const meta = {
        archivedAt,
        archivedById: BigInt(actor.userId),
        archiveReason: "Consolidated records",
        status: "archived" as const,
      };

      await db.user.createMany({
        data: (["student", "adviser", "company_representative"] as const).map(
          (role) => ({
            ...meta,
            role,
            slug: role,
            institutionId: BigInt(institutionId),
            email: `${role}@example.test`,
            name: `Synthetic ${role}`,
            givenName: "Synthetic",
            surname: role,
          })
        ),
      });

      await db.announcement.create({
        data: {
          ...meta,
          authorId: BigInt(actor.userId),
          slug: "calendar",
          scheduledAudience: "school",
          title: "Calendar",
          body: "Welcome",
          scopeType: "system_wide",
        },
      });

      const page = await run(
        listArchive({ actor, filter: { search: "consolidated" } })
      );

      expect(page.rows.map((row) => row.type).toSorted()).toStrictEqual([
        "announcement",
        "staff",
        "student",
      ]);

      const input = {
        id: "calendar",
        type: "announcement",
        archivedAt: archivedAt.toISOString(),
      };

      const denied = await run(
        outcomeOf(
          restoreArchive({ ...input, actor: { ...actor, role: "adviser" } })
        )
      );

      expect(denied.code).not.toBe("ok");
      await run(restoreArchive({ ...input, actor }));
      await expect(
        db.announcement.findUnique({ where: { slug: input.id } })
      ).resolves.toMatchObject({
        status: "draft",
        archivedAt: null,
        scheduledAudience: null,
      });
      await expect(db.job.count()).resolves.toBe(0);
    });
  });

  it("restores a student without granting login or exposing unrelated records", async () => {
    await withTestDatabase(async ({ db, run }) => {
      const { actor, institutionId } = await seedAdmin(db);
      const archivedAt = new Date("2026-04-03T12:00:00Z");

      const student = await db.user.create({
        data: {
          name: "Sam Test",
          givenName: "Sam",
          surname: "Test",
          email: "sam@example.test",
          slug: "archive-sam",
          role: "student",
          status: "archived",
          institutionId: BigInt(institutionId),
          archivedAt,
          archivedById: BigInt(actor.userId),
        },
      });

      const input = {
        actor,
        id: student.slug,
        archivedAt: archivedAt.toISOString(),
      };

      const wrong = await run(
        outcomeOf(restoreArchive({ ...input, type: "staff" }))
      );

      expect(wrong.code).not.toBe("ok");

      const stale = await run(
        outcomeOf(
          restoreArchive({
            ...input,
            type: "student",
            archivedAt: new Date(0).toISOString(),
          })
        )
      );

      expect(stale.code).not.toBe("ok");
      await run(restoreArchive({ ...input, type: "student" }));
      await expect(
        db.user.findUnique({ where: { id: student.id } })
      ).resolves.toMatchObject({ archivedAt: null, status: "deactivated" });

      const page = await run(
        listArchive({ actor, filter: { type: "student" } })
      );

      expect(page.rows).toStrictEqual([]);
    });
  });

  it("rechecks assignments and restores a program once", async () => {
    await withTestDatabase(async ({ db, run }) => {
      const { actor, institutionId } = await seedAdmin(db);

      const term = await db.academicTerm.create({
        data: {
          academicYear: "2026-2027",
          code: "2026-1",
          endDate: new Date("2026-12-18"),
          institutionId: BigInt(institutionId),
          name: "2026-2027 First Semester",
          semester: "first",
          slug: "archive-term",
          startDate: new Date("2026-08-16"),
          status: "active",
        },
      });

      const program = await db.program.create({
        data: {
          abbreviation: "BSIT",
          institutionId: BigInt(institutionId),
          name: "BS Information Technology",
          ojtStartYear: 3,
          requiredHoursDefault: 300,
          slug: "archive-program",
          totalYearLevels: 4,
        },
      });

      const archivedAt = new Date("2026-04-03T12:00:00Z");
      await db.program.update({
        where: { id: program.id },
        data: {
          status: "archived",
          archivedAt,
          archivedById: BigInt(actor.userId),
          archiveReason: "Duplicate cohort",
        },
      });

      const page = await run(
        listArchive({
          actor,
          filter: {
            type: "course",
            from: "2026-04-03",
            to: "2026-04-03",
            search: "duplicate",
          },
        })
      );

      expect(
        page.rows.map((row) => [
          row.id,
          row.subtitle.includes("Duplicate cohort"),
        ])
      ).toStrictEqual([[program.slug, true]]);

      const restore = async () =>
        await run(
          outcomeOf(
            restoreArchive({
              actor,
              id: program.slug,
              type: "program",
              archivedAt: archivedAt.toISOString(),
            })
          )
        );

      const adviser = await db.user.create({
        data: {
          name: "Archive Adviser",
          givenName: "Archive",
          surname: "Adviser",
          email: "archive-adviser@example.test",
          slug: "archive-adviser",
          role: "adviser",
          status: "active",
          institutionId: BigInt(institutionId),
        },
      });

      const assignment = await db.adviserAssignment.create({
        data: {
          slug: "changed",
          adviserId: adviser.id,
          assignedById: BigInt(actor.userId),
          termId: term.id,
          programId: program.id,
        },
      });

      const stale = await restore();
      expect(stale.code).not.toBe("ok");
      await db.adviserAssignment.update({
        where: { id: assignment.id },
        data: { status: "revoked", revokedAt: new Date() },
      });
      const success = await restore();
      expect(success.code).toBe("ok");
      const replay = await restore();
      expect(replay.code).not.toBe("ok");
      await expect(
        db.auditLog.count({
          where: { action: "archive.restore", entitySlug: program.slug },
        })
      ).resolves.toBe(1);
    });
  });
});
