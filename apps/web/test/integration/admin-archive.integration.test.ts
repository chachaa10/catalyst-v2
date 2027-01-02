import {
  listArchive,
  readArchiveRecord,
  restoreArchive,
} from "@catalyst-v2/core/reporting";
import type { ArchiveFilter } from "@catalyst-v2/core/reporting";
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

      await db.orm.public.User.createAll(
        (["student", "adviser", "company_representative"] as const).map(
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
        )
      );

      await db.orm.public.Announcement.create({
        ...meta,
        authorId: BigInt(actor.userId),
        slug: "calendar",
        scheduledAudience: "school",
        title: "Calendar",
        body: "Welcome",
        scopeType: "system_wide",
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
        db.orm.public.Announcement.where({ slug: input.id }).first()
      ).resolves.toMatchObject({
        status: "draft",
        archivedAt: null,
        scheduledAudience: null,
      });
      await expect(
        db.orm.public.Job.aggregate((a) => ({ total: a.count() })).then(
          (r) => r.total
        )
      ).resolves.toBe(0);
    });
  });

  it("restores a student without granting login or exposing unrelated records", async () => {
    await withTestDatabase(async ({ db, run }) => {
      const { actor, institutionId } = await seedAdmin(db);
      const archivedAt = new Date("2026-04-03T12:00:00Z");

      const student = await db.orm.public.User.create({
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
        db.orm.public.User.where({ id: student.id }).first()
      ).resolves.toMatchObject({ archivedAt: null, status: "deactivated" });

      const page = await run(
        listArchive({ actor, filter: { type: "student" } })
      );

      expect(page.rows).toStrictEqual([]);
    });
  });

  it("paginates, searches and filters the archive with stable totals and order", async () => {
    await withTestDatabase(async ({ db, run }) => {
      const { actor, institutionId } = await seedAdmin(db);
      const administratorId = BigInt(actor.userId);
      const archivedAt = new Date("2026-04-03T12:00:00Z");
      const lateArchivedAt = new Date("2026-05-01T12:00:00Z");
      const meta = {
        archivedAt,
        archivedById: administratorId,
        archiveReason: "Tie reason",
      };

      const term = await db.orm.public.AcademicTerm.create({
        academicYear: "2026-2027",
        code: "2026-1",
        endDate: "2026-12-18",
        institutionId: BigInt(institutionId),
        name: "2026-2027 First Semester",
        semester: "first",
        slug: "tie-term",
        startDate: "2026-08-16",
        status: "active",
      });

      await db.orm.public.AcademicTerm.where({ id: term.id }).updateFirst({
        status: "archived",
        ...meta,
      });

      const program = await db.orm.public.Program.create({
        abbreviation: "BSIT",
        institutionId: BigInt(institutionId),
        name: "BS Information Technology",
        ojtStartYear: 3,
        requiredHoursDefault: 300,
        slug: "tie-program",
        totalYearLevels: 4,
      });

      await db.orm.public.Program.where({ id: program.id }).updateFirst({
        archivedAt,
        archivedById: administratorId,
        archiveReason: null,
        status: "archived",
      });

      await db.orm.public.Section.create({
        ...meta,
        yearLevel: 3,
        sectionIdentifier: "A",
        generatedName: "Tie Section",
        slug: "tie-section",
        status: "archived",
        termId: term.id,
        programId: program.id,
      });

      await db.orm.public.Announcement.createAll([
        {
          ...meta,
          archiveReason: "Announcement reason",
          authorId: administratorId,
          body: "Welcome",
          scheduledAudience: "school",
          scopeType: "system_wide",
          slug: "tie-ann-a",
          status: "archived",
          title: "Tie Announcement A",
        },
        {
          ...meta,
          archiveReason: "Announcement reason",
          authorId: administratorId,
          body: "Welcome",
          scheduledAudience: "school",
          scopeType: "system_wide",
          slug: "tie-ann-b",
          status: "archived",
          title: "Tie Announcement B",
        },
      ]);

      await db.orm.public.User.createAll([
        {
          ...meta,
          archivedAt: lateArchivedAt,
          archiveReason: "Late entry",
          email: "late@example.test",
          givenName: "Late",
          surname: "Student",
          institutionId: BigInt(institutionId),
          name: "Late Student",
          role: "student",
          slug: "late-student",
          status: "archived",
        },
        {
          ...meta,
          archivedById: null,
          archiveReason: "Student A reason",
          email: "student-a@example.test",
          givenName: "Student",
          surname: "A",
          institutionId: BigInt(institutionId),
          name: "Unknown Actor Student",
          role: "student",
          slug: "tie-student-a",
          status: "archived",
        },
        {
          ...meta,
          archiveReason: "Student B reason",
          email: "student-b@example.test",
          givenName: "Student",
          surname: "B",
          institutionId: BigInt(institutionId),
          name: "Tie Student B",
          role: "student",
          slug: "tie-student-b",
          status: "archived",
        },
      ]);

      const pageOf = async (
        page: number,
        size: number,
        filter: ArchiveFilter = { type: "all" }
      ) =>
        await run(
          listArchive({
            actor,
            filter,
            pagination: { page, size },
          })
        );

      const first = await pageOf(1, 3);
      const second = await pageOf(2, 3);
      const third = await pageOf(3, 3);
      const clamped = await pageOf(99, 3);
      const all = await run(listArchive({ actor, filter: { type: "all" } }));

      expect({
        allIds: all.rows.map((row) => row.id),
        clampedIds: clamped.rows.map((row) => row.id),
        firstIds: first.rows.map((row) => row.id),
        firstTotal: first.rowCount,
        secondIds: second.rows.map((row) => row.id),
        thirdIds: third.rows.map((row) => row.id),
      }).toStrictEqual({
        allIds: [
          "late-student",
          "tie-term",
          "tie-student-a",
          "tie-student-b",
          "tie-section",
          "tie-program",
          "tie-ann-a",
          "tie-ann-b",
        ],
        clampedIds: ["tie-ann-a", "tie-ann-b"],
        firstIds: ["late-student", "tie-term", "tie-student-a"],
        firstTotal: 8,
        secondIds: ["tie-student-b", "tie-section", "tie-program"],
        thirdIds: ["tie-ann-a", "tie-ann-b"],
      });

      const searchProgramme = await pageOf(1, 10, {
        type: "all",
        search: "BSIT",
      });
      const searchSection = await pageOf(1, 10, {
        type: "all",
        search: "Tie Section",
      });
      const searchFallbackReason = await pageOf(1, 10, {
        type: "all",
        search: "No reason recorded",
      });
      const searchUnknownActor = await pageOf(1, 10, {
        type: "all",
        search: "Unknown",
      });
      const dateFiltered = await pageOf(1, 10, {
        type: "all",
        from: "2026-05-01",
        to: "2026-05-01",
      });
      const courseFiltered = await pageOf(1, 10, { type: "course" });
      const courseRecord = await run(
        readArchiveRecord({ actor, id: "tie-program", type: "course" })
      );

      expect({
        courseFields: [
          {
            fields: courseRecord.fields.slice(0, -2),
            id: courseFiltered.rows[0]?.id,
            type: courseFiltered.rows[0]?.type,
          },
        ],
        dateIds: dateFiltered.rows.map((row) => row.id),
        fallbackReasonIds: searchFallbackReason.rows.map((row) => row.id),
        programmeIds: searchProgramme.rows.map((row) => row.id),
        sectionIds: searchSection.rows.map((row) => row.id),
        unknownActorIds: searchUnknownActor.rows.map((row) => row.id),
      }).toStrictEqual({
        courseFields: [
          {
            fields: [{ label: "Code", value: "BSIT" }],
            id: "tie-program",
            type: "course",
          },
        ],
        dateIds: ["late-student"],
        fallbackReasonIds: ["tie-program"],
        programmeIds: ["tie-program"],
        sectionIds: ["tie-section"],
        unknownActorIds: ["tie-student-a"],
      });

      const restored = await run(
        restoreArchive({
          actor,
          id: "tie-ann-a",
          type: "announcement",
          archivedAt: archivedAt.toISOString(),
        })
      );
      const afterRestore = await pageOf(1, 3);

      expect({
        afterRestoreIds: afterRestore.rows.map((row) => row.id),
        afterRestoreTotal: afterRestore.rowCount,
        restoredId: restored.id,
      }).toStrictEqual({
        afterRestoreIds: ["late-student", "tie-term", "tie-student-a"],
        afterRestoreTotal: 7,
        restoredId: "tie-ann-a",
      });
    });
  });

  it("rechecks assignments and restores a program once", async () => {
    await withTestDatabase(async ({ db, run }) => {
      const { actor, institutionId } = await seedAdmin(db);

      const term = await db.orm.public.AcademicTerm.create({
        academicYear: "2026-2027",
        code: "2026-1",
        endDate: "2026-12-18",
        institutionId: BigInt(institutionId),
        name: "2026-2027 First Semester",
        semester: "first",
        slug: "archive-term",
        startDate: "2026-08-16",
        status: "active",
      });

      const program = await db.orm.public.Program.create({
        abbreviation: "BSIT",
        institutionId: BigInt(institutionId),
        name: "BS Information Technology",
        ojtStartYear: 3,
        requiredHoursDefault: 300,
        slug: "archive-program",
        totalYearLevels: 4,
      });

      const archivedAt = new Date("2026-04-03T12:00:00Z");
      await db.orm.public.Program.where({ id: program.id }).updateFirst({
        status: "archived",
        archivedAt,
        archivedById: BigInt(actor.userId),
        archiveReason: "Duplicate cohort",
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

      const adviser = await db.orm.public.User.create({
        name: "Archive Adviser",
        givenName: "Archive",
        surname: "Adviser",
        email: "archive-adviser@example.test",
        slug: "archive-adviser",
        role: "adviser",
        status: "active",
        institutionId: BigInt(institutionId),
      });

      const assignment = await db.orm.public.AdviserAssignment.create({
        slug: "changed",
        adviserId: adviser.id,
        assignedById: BigInt(actor.userId),
        termId: term.id,
        programId: program.id,
      });

      const stale = await restore();
      expect(stale.code).not.toBe("ok");
      await db.orm.public.AdviserAssignment.where({
        id: assignment.id,
      }).updateFirst({ status: "revoked", revokedAt: new Date() });
      const success = await restore();
      expect(success.code).toBe("ok");
      const replay = await restore();
      expect(replay.code).not.toBe("ok");
      await expect(
        db.orm.public.AuditLog.where({
          action: "archive.restore",
          entitySlug: program.slug,
        })
          .aggregate((a) => ({ total: a.count() }))
          .then((r) => r.total)
      ).resolves.toBe(1);
    });
  });
});
