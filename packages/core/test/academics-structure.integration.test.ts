import { RoleScope, UserRole } from "@catalyst-v2/db/generated";
import {
  archiveSection,
  archiveSectionCourse,
  archiveTerm,
  assignSectionCourse,
  createSection,
  createSectionCourse,
  createTerm,
  getActiveTerm,
  getCatalog,
  getSection,
  getSectionCourse,
  getTerm,
  listAdvisers,
  listPrograms,
  listSectionCourses,
  listSections,
  listTerms,
  reassignAdviser,
  reassignAdvisers,
  restoreSection,
  restoreSectionCourse,
  restoreTerm,
  setProgramHoursTarget,
  setProgramOjtStart,
  updateTerm,
} from "@core/modules/academics/academics.public";
import { readPlacementProgress } from "@core/modules/placements/placements.public";
import type { Actor } from "@core/shared/actor";
import { seedAcademics } from "@core/test/harness/academics.fixture";
import { withTestDatabase } from "@core/test/harness/database";
import { seedMinimum } from "@core/test/harness/minimum.fixture";
import { seedPlacement } from "@core/test/harness/placements.fixture";
import { createActor } from "@core/test/harness/recruitment.fixture";
import { Effect } from "effect";
import { describe, expect, it } from "vitest";

const outcomeOf = Effect.fn("test.outcomeOf")(function* outcomeOf<
  A,
  E extends { code: string; message: string },
  R,
>(effect: Effect.Effect<A, E, R>) {
  return yield* effect.pipe(
    Effect.match({
      onFailure: (error) => ({ code: error.code, message: error.message }),
      onSuccess: () => ({ code: "ok", message: "" }),
    })
  );
});

const bareAdmin = {
  assignmentId: "assignment-catalog-admin",
  role: "admin",
  scopeId: null,
  scopeType: "global",
  userId: "user-catalog-admin",
} satisfies Actor;

describe("terms", () => {
  it("creates a term, reads it back, lists it, and finds the active term", async () => {
    await withTestDatabase(async ({ db, run }) => {
      const seed = await seedMinimum(db);

      const created = await run(
        createTerm({
          actor: seed.adminActor,
          code: " 1t-2027 ",
          endsAt: "2027-05-31T00:00:00.000Z",
          name: " First Trimester ",
          startsAt: "2027-01-04T00:00:00.000Z",
          state: "planned",
        })
      );

      expect(created).toMatchObject({
        code: "1T-2027",
        name: "First Trimester",
        sectionCount: 0,
        state: "planned",
      });

      const detail = await run(
        getTerm({ actor: seed.adminActor, id: created.id })
      );

      expect([detail?.code, detail?.sectionCount]).toStrictEqual([
        "1T-2027",
        0,
      ]);

      const rows = await run(
        listTerms({
          actor: seed.adminActor,
          search: "1t-2027",
          state: "all",
        })
      );

      expect(rows.map((row) => row.id)).toContain(created.id);

      const active = await run(getActiveTerm({ actor: seed.adminActor }));

      expect(active?.id).toBe(seed.termId);

      const audit = await db.auditEvent.findMany({
        where: { action: "term.create", targetId: created.id },
      });

      expect({
        actorId: audit[0]?.actorId,
        count: audit.length,
        outcome: audit[0]?.outcome,
      }).toStrictEqual({
        actorId: seed.adminActor.userId,
        count: 1,
        outcome: "done",
      });
    });
  });

  it("keeps one active term and refuses a second one", async () => {
    await withTestDatabase(async ({ db, run }) => {
      const seed = await seedMinimum(db);

      const first = await run(
        createTerm({
          actor: seed.adminActor,
          code: "ACTIVE-A",
          endsAt: "2027-05-31T00:00:00.000Z",
          name: "First Trimester",
          startsAt: "2027-01-04T00:00:00.000Z",
          state: "active",
        })
      );

      expect(first.state).toBe("active");

      const second = await run(
        outcomeOf(
          createTerm({
            actor: seed.adminActor,
            code: "ACTIVE-B",
            endsAt: "2027-09-30T00:00:00.000Z",
            name: "Second Trimester",
            startsAt: "2027-06-01T00:00:00.000Z",
            state: "active",
          })
        )
      );

      expect(second.code).toBe("CONFLICT");
      await expect(
        db.term.count({ where: { code: "ACTIVE-B" } })
      ).resolves.toBe(0);
    });
  });

  it("updates a term and refuses dates in the wrong order", async () => {
    await withTestDatabase(async ({ db, run }) => {
      const school = await seedAcademics(db);
      const seed = await seedMinimum(db);

      await run(
        updateTerm({
          actor: seed.adminActor,
          code: school.termCode,
          endsAt: "2026-12-18T00:00:00.000Z",
          id: school.termId,
          name: "First Semester (revised)",
          startsAt: "2026-08-03T00:00:00.000Z",
        })
      );

      const row = await db.term.findUnique({ where: { id: school.termId } });
      expect([row?.name, row?.endsAt.toISOString()]).toStrictEqual([
        "First Semester (revised)",
        "2026-12-18T00:00:00.000Z",
      ]);

      const audit = await db.auditEvent.findMany({
        where: { action: "term.update", targetId: school.termId },
      });

      expect({ count: audit.length, outcome: audit[0]?.outcome }).toStrictEqual(
        {
          count: 1,
          outcome: "done",
        }
      );

      const reversed = await run(
        outcomeOf(
          updateTerm({
            actor: seed.adminActor,
            code: school.termCode,
            endsAt: "2026-07-01T00:00:00.000Z",
            id: school.termId,
            name: "Bad dates",
            startsAt: "2026-08-03T00:00:00.000Z",
          })
        )
      );

      expect(reversed.code).toBe("VALIDATION");

      const unchanged = await db.term.findUnique({
        where: { id: school.termId },
      });

      expect(unchanged?.name).toBe("First Semester (revised)");
    });
  });

  it("archives and restores a planned term and refuses a write while archived", async () => {
    await withTestDatabase(async ({ db, run }) => {
      const seed = await seedMinimum(db);

      const created = await run(
        createTerm({
          actor: seed.adminActor,
          code: "3T-2027",
          endsAt: "2027-09-30T00:00:00.000Z",
          name: "Third Trimester",
          startsAt: "2027-06-01T00:00:00.000Z",
          state: "planned",
        })
      );

      const archived = await run(
        archiveTerm({
          actor: seed.adminActor,
          id: created.id,
          reason: " The term moved. ",
        })
      );

      const archiveAudit = await db.auditEvent.findMany({
        where: { action: "term.archived", targetId: created.id },
      });

      expect({
        archived: archived.archivedAt !== null,
        count: archiveAudit.length,
        outcome: archiveAudit[0]?.outcome,
        reason: archiveAudit[0]?.reason,
      }).toStrictEqual({
        archived: true,
        count: 1,
        outcome: "success",
        reason: "The term moved.",
      });

      const write = await run(
        outcomeOf(
          updateTerm({
            actor: seed.adminActor,
            code: "3T-2027",
            endsAt: "2027-10-31T00:00:00.000Z",
            id: created.id,
            name: "Third Trimester (revised)",
            startsAt: "2027-06-01T00:00:00.000Z",
          })
        )
      );

      expect([write.code, write.message.includes("archived")]).toStrictEqual([
        "CONFLICT",
        true,
      ]);

      const secondArchive = await run(
        outcomeOf(
          archiveTerm({
            actor: seed.adminActor,
            id: created.id,
            reason: "Again.",
          })
        )
      );

      expect(secondArchive.code).toBe("CONFLICT");

      const restored = await run(
        restoreTerm({
          actor: seed.adminActor,
          id: created.id,
          reason: "The term returned.",
        })
      );

      const restoreAuditCount = await db.auditEvent.count({
        where: { action: "term.restored", targetId: created.id },
      });

      expect({
        archived: restored.archivedAt !== null,
        auditCount: restoreAuditCount,
      }).toStrictEqual({ archived: false, auditCount: 1 });

      const secondRestore = await run(
        outcomeOf(
          restoreTerm({
            actor: seed.adminActor,
            id: created.id,
            reason: "Again.",
          })
        )
      );

      expect([
        secondRestore.code,
        secondRestore.message.includes("not archived"),
      ]).toStrictEqual(["CONFLICT", true]);
    });
  });

  it("refuses to archive the active term", async () => {
    await withTestDatabase(async ({ db, run }) => {
      const seed = await seedMinimum(db);

      const outcome = await run(
        outcomeOf(
          archiveTerm({
            actor: seed.adminActor,
            id: seed.termId,
            reason: "The term ended.",
          })
        )
      );

      expect(outcome.code).toBe("CONFLICT");
      expect(outcome.message).toContain("active term");
      const row = await db.term.findUnique({ where: { id: seed.termId } });
      expect(row?.archivedAt).toBeNull();
    });
  });

  it("reports a missing term as absent and refuses its archive", async () => {
    await withTestDatabase(async ({ db, run }) => {
      const seed = await seedMinimum(db);

      const detail = await run(
        getTerm({ actor: seed.adminActor, id: "no-such-term" })
      );

      expect(detail).toBeNull();

      const outcome = await run(
        outcomeOf(
          archiveTerm({
            actor: seed.adminActor,
            id: "no-such-term",
            reason: "Missing.",
          })
        )
      );

      expect(outcome.code).toBe("NOT_FOUND");
      await expect(
        db.auditEvent.count({ where: { targetId: "no-such-term" } })
      ).resolves.toBe(0);
    });
  });

  it("denies a term write to the auditor role", async () => {
    await withTestDatabase(async ({ db, run }) => {
      const seed = await seedMinimum(db);

      const outcome = await run(
        outcomeOf(
          createTerm({
            actor: seed.auditorActor,
            code: "4T-2027",
            endsAt: "2027-05-31T00:00:00.000Z",
            name: "Fourth Trimester",
            startsAt: "2027-01-04T00:00:00.000Z",
            state: "planned",
          })
        )
      );

      expect(outcome.code).toBe("FORBIDDEN");
      await expect(db.term.count({ where: { code: "4T-2027" } })).resolves.toBe(
        0
      );

      const denied = await db.auditEvent.findMany({
        where: {
          action: "term.create",
          actorId: seed.auditorActor.userId,
        },
      });

      expect(denied).toHaveLength(1);
      expect(denied[0]?.outcome).toBe("denied");
      expect(denied[0]?.reason).toBe("no permission");
    });
  });
});

describe("sections", () => {
  it("creates a section, reads it, lists it, archives it, and restores it", async () => {
    await withTestDatabase(async ({ db, run }) => {
      const school = await seedAcademics(db);
      const seed = await seedMinimum(db);

      const section = await run(
        createSection({
          actor: seed.adminActor,
          code: "bsce-3b",
          programCode: "bsce",
          termCode: school.termCode,
        })
      );

      expect([section.code, section.courseCount]).toStrictEqual(["BSCE3B", 0]);

      const detail = await run(
        getSection({ actor: seed.adminActor, id: section.id })
      );

      expect(detail).toMatchObject({
        archivedAt: null,
        code: "BSCE3B",
        courseCount: 0,
        studentCount: 0,
        termCode: school.termCode,
      });

      const listed = await run(
        listSections({
          actor: seed.adminActor,
          programCode: "",
          search: "BSCE3B",
          termCode: "",
        })
      );

      const archived = await run(
        archiveSection({
          actor: seed.adminActor,
          id: section.id,
          reason: "The section closed.",
        })
      );

      const archiveAuditCount = await db.auditEvent.count({
        where: { action: "section.archived", targetId: section.id },
      });

      expect({
        archived: archived.archivedAt !== null,
        auditCount: archiveAuditCount,
      }).toStrictEqual({ archived: true, auditCount: 1 });

      const visible = await run(
        listSections({
          actor: seed.adminActor,
          programCode: "",
          search: "BSCE3B",
          termCode: "",
        })
      );

      const archivedRows = await run(
        listSections({
          actor: seed.adminActor,
          archive: "archived",
          programCode: "",
          search: "BSCE3B",
          termCode: "",
        })
      );

      expect({
        archivedListed: archivedRows.some((row) => row.id === section.id),
        listed: listed.some((row) => row.id === section.id),
        visibleListed: visible.some((row) => row.id === section.id),
      }).toStrictEqual({
        archivedListed: true,
        listed: true,
        visibleListed: false,
      });

      const restored = await run(
        restoreSection({
          actor: seed.adminActor,
          id: section.id,
          reason: "The section reopened.",
        })
      );

      const restoreAuditCount = await db.auditEvent.count({
        where: { action: "section.restored", targetId: section.id },
      });

      expect({
        archived: restored.archivedAt !== null,
        auditCount: restoreAuditCount,
      }).toStrictEqual({ archived: false, auditCount: 1 });
    });
  });

  it("refuses to archive a section that still holds a section course", async () => {
    await withTestDatabase(async ({ db, run }) => {
      const seed = await seedMinimum(db);

      const outcome = await run(
        outcomeOf(
          archiveSection({
            actor: seed.adminActor,
            id: seed.sectionId,
            reason: "The section closed.",
          })
        )
      );

      expect(outcome.code).toBe("CONFLICT");
      expect(outcome.message).toContain("section courses");

      const row = await db.section.findUnique({
        where: { id: seed.sectionId },
      });

      expect(row?.archivedAt).toBeNull();

      const restore = await run(
        outcomeOf(
          restoreSection({
            actor: seed.adminActor,
            id: seed.sectionId,
            reason: "It never closed.",
          })
        )
      );

      expect(restore.code).toBe("CONFLICT");
      expect(restore.message).toContain("not archived");
    });
  });

  it("reports a missing section and refuses a course in an archived section", async () => {
    await withTestDatabase(async ({ db, run }) => {
      const school = await seedAcademics(db);
      const seed = await seedMinimum(db);

      const detail = await run(
        getSection({ actor: seed.adminActor, id: "no-such-section" })
      );

      expect(detail).toBeNull();

      const missing = await run(
        outcomeOf(
          archiveSection({
            actor: seed.adminActor,
            id: "no-such-section",
            reason: "Missing.",
          })
        )
      );

      expect(missing.code).toBe("NOT_FOUND");

      const section = await run(
        createSection({
          actor: seed.adminActor,
          code: "BSCE3C",
          programCode: "bsce",
          termCode: school.termCode,
        })
      );

      await run(
        archiveSection({
          actor: seed.adminActor,
          id: section.id,
          reason: "The section closed.",
        })
      );

      const course = await run(
        outcomeOf(
          createSectionCourse({
            actor: seed.adminActor,
            adviserId: seed.adviserActor.userId,
            courseCode: "OJT",
            sectionId: section.id,
          })
        )
      );

      expect(course.code).toBe("CONFLICT");
      expect(course.message).toContain("archived");
      await expect(
        db.sectionCourse.count({ where: { sectionId: section.id } })
      ).resolves.toBe(0);
    });
  });
});

describe("section courses", () => {
  it("creates a section course, reads it, and lists it with the adviser", async () => {
    await withTestDatabase(async ({ db, run }) => {
      const school = await seedAcademics(db);
      const seed = await seedMinimum(db);

      const section = await run(
        createSection({
          actor: seed.adminActor,
          code: "BSCE3D",
          programCode: "bsce",
          termCode: school.termCode,
        })
      );

      const created = await run(
        createSectionCourse({
          actor: seed.adminActor,
          adviserId: seed.adviserActor.userId,
          courseCode: "ojt",
          sectionId: section.id,
        })
      );

      expect(created).toMatchObject({
        adviserId: seed.adviserActor.userId,
        adviserName: "Ada Adviser",
        archivedAt: null,
        courseCode: "OJT",
        courseName: "On-the-Job Training",
        sectionCode: "BSCE3D",
        studentCount: 0,
        termCode: school.termCode,
      });

      const detail = await run(
        getSectionCourse({ actor: seed.adminActor, id: created.id })
      );

      expect([detail?.id, detail?.students]).toStrictEqual([created.id, []]);

      const rows = await run(
        listSectionCourses({ actor: seed.adminActor, search: "BSCE3D" })
      );

      expect({
        adviserName: rows.find((row) => row.id === created.id)?.adviserName,
        listed: rows.some((row) => row.id === created.id),
      }).toStrictEqual({ adviserName: "Ada Adviser", listed: true });

      const advisers = await run(listAdvisers({ actor: seed.adminActor }));

      const adviser = advisers.find(
        (row) => row.id === seed.adviserActor.userId
      );

      const audit = await db.auditEvent.findMany({
        where: { action: "section_course.created", targetId: created.id },
      });

      expect({
        adviserName: adviser?.name,
        count: audit.length,
        outcome: audit[0]?.outcome,
      }).toStrictEqual({
        adviserName: "Ada Adviser",
        count: 1,
        outcome: "success",
      });

      const missing = await run(
        getSectionCourse({ actor: seed.adminActor, id: "no-such-course" })
      );

      expect(missing).toBeNull();
    });
  });

  it("refuses a second section course for the same course", async () => {
    await withTestDatabase(async ({ db, run }) => {
      const school = await seedAcademics(db);
      const seed = await seedMinimum(db);

      const section = await run(
        createSection({
          actor: seed.adminActor,
          code: "BSCE3E",
          programCode: "bsce",
          termCode: school.termCode,
        })
      );

      const input = {
        actor: seed.adminActor,
        adviserId: seed.adviserActor.userId,
        courseCode: "OJT",
        sectionId: section.id,
      };

      await run(createSectionCourse(input));

      const outcome = await run(outcomeOf(createSectionCourse(input)));

      expect(outcome.code).toBe("CONFLICT");
      expect(outcome.message).toContain("already in the section");
    });
  });

  it("archives and restores a section course and refuses a change while archived", async () => {
    await withTestDatabase(async ({ db, run }) => {
      const school = await seedAcademics(db);
      const seed = await seedMinimum(db);

      const section = await run(
        createSection({
          actor: seed.adminActor,
          code: "BSCE3F",
          programCode: "bsce",
          termCode: school.termCode,
        })
      );

      const created = await run(
        createSectionCourse({
          actor: seed.adminActor,
          adviserId: seed.adviserActor.userId,
          courseCode: "OJT",
          sectionId: section.id,
        })
      );

      const archived = await run(
        archiveSectionCourse({
          actor: seed.adminActor,
          id: created.id,
          reason: "The course closed.",
        })
      );

      const archiveAuditCount = await db.auditEvent.count({
        where: { action: "section_course.archived", targetId: created.id },
      });

      expect({
        archived: archived.archivedAt !== null,
        auditCount: archiveAuditCount,
      }).toStrictEqual({ archived: true, auditCount: 1 });

      const change = await run(
        outcomeOf(
          reassignAdviser({
            actor: seed.adminActor,
            adviserId: seed.adviserActor.userId,
            id: created.id,
            reason: "Try the change.",
          })
        )
      );

      expect([change.code, change.message.includes("archived")]).toStrictEqual([
        "CONFLICT",
        true,
      ]);

      const restored = await run(
        restoreSectionCourse({
          actor: seed.adminActor,
          id: created.id,
          reason: "The course reopened.",
        })
      );

      const restoreAuditCount = await db.auditEvent.count({
        where: { action: "section_course.restored", targetId: created.id },
      });

      expect({
        archived: restored.archivedAt !== null,
        auditCount: restoreAuditCount,
      }).toStrictEqual({ archived: false, auditCount: 1 });

      const secondRestore = await run(
        outcomeOf(
          restoreSectionCourse({
            actor: seed.adminActor,
            id: created.id,
            reason: "Again.",
          })
        )
      );

      expect([
        secondRestore.code,
        secondRestore.message.includes("not archived"),
      ]).toStrictEqual(["CONFLICT", true]);
    });
  });

  it("reassigns one adviser and reports the failed row in a batch", async () => {
    await withTestDatabase(async ({ db, run }) => {
      const school = await seedAcademics(db);
      const seed = await seedMinimum(db);

      const nextAdviser = await createActor(db, {
        name: "Nina Next",
        role: UserRole.ADVISER,
        scopeId: seed.sectionId,
        scopeType: RoleScope.SECTION,
      });

      const firstSection = await run(
        createSection({
          actor: seed.adminActor,
          code: "BSCE3G",
          programCode: "bsce",
          termCode: school.termCode,
        })
      );

      const secondSection = await run(
        createSection({
          actor: seed.adminActor,
          code: "BSCE3H",
          programCode: "bsce",
          termCode: school.termCode,
        })
      );

      const first = await run(
        createSectionCourse({
          actor: seed.adminActor,
          adviserId: seed.adviserActor.userId,
          courseCode: "OJT",
          sectionId: firstSection.id,
        })
      );

      const second = await run(
        createSectionCourse({
          actor: seed.adminActor,
          adviserId: seed.adviserActor.userId,
          courseCode: "OJT",
          sectionId: secondSection.id,
        })
      );

      const one = await run(
        reassignAdviser({
          actor: seed.adminActor,
          adviserId: nextAdviser.userId,
          id: first.id,
          reason: "The first adviser moved.",
        })
      );

      expect([one.adviserId, one.adviserName]).toStrictEqual([
        nextAdviser.userId,
        "Nina Next",
      ]);

      const batch = await run(
        reassignAdvisers({
          actor: seed.adminActor,
          adviserId: nextAdviser.userId,
          ids: [second.id, "no-such-course"],
          reason: "The second adviser moved.",
        })
      );

      expect({
        succeeded: batch.succeeded,
        updated: batch.updated,
      }).toStrictEqual({ succeeded: [second.id], updated: 1 });
      expect(batch.failed).toStrictEqual([
        { id: "no-such-course", message: "Unknown section course." },
      ]);

      const audit = await db.auditEvent.findMany({
        where: { action: "section_course.adviser_changed" },
      });

      expect({
        count: audit.length,
        settled: audit.every((row) => row.outcome === "success"),
      }).toStrictEqual({ count: 2, settled: true });

      const stored = await db.sectionCourse.findUnique({
        where: { id: second.id },
      });

      expect(stored?.adviserId).toBe(nextAdviser.userId);
    });
  });

  it("denies a section-course write to the adviser role", async () => {
    await withTestDatabase(async ({ db, run }) => {
      const seed = await seedMinimum(db);

      const outcome = await run(
        outcomeOf(
          createSectionCourse({
            actor: seed.adviserActor,
            adviserId: seed.adviserActor.userId,
            courseCode: "OJT",
            sectionId: seed.sectionId,
          })
        )
      );

      expect(outcome.code).toBe("FORBIDDEN");
      await expect(
        db.sectionCourse.count({ where: { sectionId: seed.sectionId } })
      ).resolves.toBe(1);
    });
  });
});

describe("catalog", () => {
  it("reads the programs from the database and the courses from the catalog", async () => {
    await withTestDatabase(async ({ db, run }) => {
      const seed = await seedMinimum(db);

      const catalog = await run(getCatalog({ actor: seed.adminActor }));

      expect(catalog.courses).toHaveLength(14);
      expect(catalog.courses).toContainEqual({
        code: "OJT",
        defaultHours: 300,
        name: "On-the-Job Training",
        programCode: "bsce",
      });
      expect(
        catalog.courses.find((course) => course.programCode === "bsce")
      ).toMatchObject({
        code: "OJT",
        defaultHours: 300,
        name: "On-the-Job Training",
      });
      expect(catalog.programs).toStrictEqual([
        { code: "BSCE", name: "BS Civil Engineering", ojtStartYear: 3 },
      ]);
    });
  });

  it("falls back to the shared catalog when the database holds no program", async () => {
    await withTestDatabase(async ({ db, run }) => {
      await expect(db.program.count()).resolves.toBe(0);

      const catalog = await run(getCatalog({ actor: bareAdmin }));

      expect(catalog.programs).toHaveLength(14);
      expect(catalog.programs).toContainEqual({
        code: "bsce",
        name: "BS Civil Engineering",
        ojtStartYear: 3,
      });
      expect(catalog.courses).toHaveLength(14);
      expect(catalog.courses).toContainEqual({
        code: "OJT",
        defaultHours: 300,
        name: "On-the-Job Training",
        programCode: "bsce",
      });
    });
  });
});

describe("enrollment", () => {
  it("assigns the student to the section course and repeats without a new row", async () => {
    await withTestDatabase(async ({ db, run }) => {
      const placement = await seedPlacement(db, { status: "ended" });

      const enrollment = await run(
        assignSectionCourse({
          actor: placement.adminActor,
          profileId: placement.profileId,
          sectionCourseId: placement.sectionCourseId,
        })
      );

      expect([enrollment.status, enrollment.profileId]).toStrictEqual([
        "active",
        placement.profileId,
      ]);

      const stored = await db.courseEnrollment.findUnique({
        where: {
          profileId_sectionCourseId: {
            profileId: placement.profileId,
            sectionCourseId: placement.sectionCourseId,
          },
        },
      });

      expect([stored?.status, stored?.termId]).toStrictEqual([
        "active",
        placement.termId,
      ]);

      const audit = await db.auditEvent.findMany({
        where: {
          action: "course_enrollment.assigned",
          targetId: placement.profileId,
        },
      });

      expect({ count: audit.length, outcome: audit[0]?.outcome }).toStrictEqual(
        { count: 1, outcome: "success" }
      );

      const again = await run(
        assignSectionCourse({
          actor: placement.adminActor,
          profileId: placement.profileId,
          sectionCourseId: placement.sectionCourseId,
        })
      );

      const enrollmentCount = await db.courseEnrollment.count({
        where: { profileId: placement.profileId },
      });

      const auditCount = await db.auditEvent.count({
        where: {
          action: "course_enrollment.assigned",
          targetId: placement.profileId,
        },
      });

      expect({
        auditCount,
        enrollmentCount,
        sameId: again.id === enrollment.id,
      }).toStrictEqual({ auditCount: 1, enrollmentCount: 1, sameId: true });
    });
  });

  it("refuses a section course outside the active term", async () => {
    await withTestDatabase(async ({ db, run }) => {
      const placement = await seedPlacement(db, { status: "ended" });

      const term = await run(
        createTerm({
          actor: placement.adminActor,
          code: "PLANNED-2027",
          endsAt: "2027-05-31T00:00:00.000Z",
          name: "Planned Term",
          startsAt: "2027-01-04T00:00:00.000Z",
          state: "planned",
        })
      );

      const section = await run(
        createSection({
          actor: placement.adminActor,
          code: "BSCE3K",
          programCode: "bsce",
          termCode: term.code,
        })
      );

      const course = await run(
        createSectionCourse({
          actor: placement.adminActor,
          adviserId: placement.adviserActor.userId,
          courseCode: "OJT",
          sectionId: section.id,
        })
      );

      const outcome = await run(
        outcomeOf(
          assignSectionCourse({
            actor: placement.adminActor,
            profileId: placement.profileId,
            sectionCourseId: course.id,
          })
        )
      );

      expect(outcome.code).toBe("CONFLICT");
      expect(outcome.message).toContain("active term");
      await expect(
        db.courseEnrollment.count({
          where: { profileId: placement.profileId },
        })
      ).resolves.toBe(0);
    });
  });

  it("reports a missing student and a missing section course", async () => {
    await withTestDatabase(async ({ db, run }) => {
      const placement = await seedPlacement(db, { status: "ended" });

      const student = await run(
        outcomeOf(
          assignSectionCourse({
            actor: placement.adminActor,
            profileId: "no-such-student",
            sectionCourseId: placement.sectionCourseId,
          })
        )
      );

      expect(student.code).toBe("NOT_FOUND");

      const course = await run(
        outcomeOf(
          assignSectionCourse({
            actor: placement.adminActor,
            profileId: placement.profileId,
            sectionCourseId: "no-such-course",
          })
        )
      );

      expect(course.code).toBe("NOT_FOUND");
      await expect(
        db.courseEnrollment.count({
          where: { profileId: placement.profileId },
        })
      ).resolves.toBe(0);
    });
  });

  it("denies the assignment to the adviser role", async () => {
    await withTestDatabase(async ({ db, run }) => {
      const placement = await seedPlacement(db, { status: "ended" });

      const outcome = await run(
        outcomeOf(
          assignSectionCourse({
            actor: placement.adviserActor,
            profileId: placement.profileId,
            sectionCourseId: placement.sectionCourseId,
          })
        )
      );

      expect(outcome.code).toBe("FORBIDDEN");
      await expect(
        db.courseEnrollment.count({
          where: { profileId: placement.profileId },
        })
      ).resolves.toBe(0);
    });
  });
});

describe("programs", () => {
  it("lists the program with its counts and sets the hours target", async () => {
    await withTestDatabase(async ({ db, run }) => {
      const placement = await seedPlacement(db);

      const before = await run(listPrograms({ actor: placement.adminActor }));

      expect(
        before.find((row) => row.id === placement.programId)
      ).toMatchObject({
        code: "BSCE",
        name: "BS Civil Engineering",
        ojtStartYear: 3,
        ojtTargetMinutes: null,
        sectionCount: 1,
        studentCount: 1,
      });

      const updated = await run(
        setProgramHoursTarget({
          actor: placement.adviserActor,
          id: placement.programId,
          minutes: 36_000,
        })
      );

      expect([updated.ojtTargetMinutes, updated.studentCount]).toStrictEqual([
        36_000, 1,
      ]);

      const audit = await db.auditEvent.findMany({
        where: {
          action: "program.hours_target",
          targetId: placement.programId,
        },
      });

      expect({
        actorId: audit[0]?.actorId,
        count: audit.length,
        metadata: audit[0]?.metadata,
        outcome: audit[0]?.outcome,
      }).toStrictEqual({
        actorId: placement.adviserActor.userId,
        count: 1,
        metadata: { fromMinutes: null, toMinutes: 36_000 },
        outcome: "done",
      });

      const after = await run(listPrograms({ actor: placement.adminActor }));

      expect(
        after.find((row) => row.id === placement.programId)?.ojtTargetMinutes
      ).toBe(36_000);
    });
  });

  it("refuses a target that is not a positive whole number", async () => {
    await withTestDatabase(async ({ db, run }) => {
      const placement = await seedPlacement(db);

      const target = async (minutes: number) =>
        await run(
          outcomeOf(
            setProgramHoursTarget({
              actor: placement.adviserActor,
              id: placement.programId,
              minutes,
            })
          )
        );

      const zero = await target(0);
      const negative = await target(-60);
      const fraction = await target(90.5);

      expect(zero.code).toBe("VALIDATION");
      expect(negative.code).toBe("VALIDATION");
      expect(fraction.code).toBe("VALIDATION");

      const program = await db.program.findUnique({
        where: { id: placement.programId },
      });

      expect(program?.ojtTargetMinutes).toBeNull();
      await expect(
        db.auditEvent.count({ where: { action: "program.hours_target" } })
      ).resolves.toBe(0);
    });
  });

  it("denies the target to the admin and to an adviser outside the program", async () => {
    await withTestDatabase(async ({ db, run }) => {
      const placement = await seedPlacement(db);

      const admin = await run(
        outcomeOf(
          setProgramHoursTarget({
            actor: placement.adminActor,
            id: placement.programId,
            minutes: 36_000,
          })
        )
      );

      expect(admin.code).toBe("FORBIDDEN");

      const outsider = await run(
        outcomeOf(
          setProgramHoursTarget({
            actor: {
              ...placement.nextAdviserActor,
              role: "adviser",
              scopeType: "section",
            } satisfies Actor,
            id: placement.programId,
            minutes: 36_000,
          })
        )
      );

      expect(outsider.code).toBe("FORBIDDEN");
      expect(outsider.message).toContain("adviser assigned to the program");

      const program = await db.program.findUnique({
        where: { id: placement.programId },
      });

      expect(program?.ojtTargetMinutes).toBeNull();
    });
  });

  it("reports a missing program as NOT_FOUND", async () => {
    await withTestDatabase(async ({ db, run }) => {
      const placement = await seedPlacement(db);

      const outcome = await run(
        outcomeOf(
          setProgramHoursTarget({
            actor: placement.adviserActor,
            id: "no-such-program",
            minutes: 36_000,
          })
        )
      );

      expect(outcome.code).toBe("NOT_FOUND");
      expect(outcome.message).toContain("Program not found");
    });
  });

  it("applies the new target to a student who has not completed OJT", async () => {
    await withTestDatabase(async ({ db, run }) => {
      const placement = await seedPlacement(db);

      const before = await run(
        readPlacementProgress({
          actor: placement.adviserActor,
          placementId: placement.placementId,
        })
      );

      expect(before.completionStatus).toBeNull();
      expect(before.hours?.targetMinutes).toBeNull();

      await run(
        setProgramHoursTarget({
          actor: placement.adviserActor,
          id: placement.programId,
          minutes: 48_000,
        })
      );

      const after = await run(
        readPlacementProgress({
          actor: placement.adviserActor,
          placementId: placement.placementId,
        })
      );

      expect(after.completionStatus).toBeNull();
      expect(after.hours?.recordedMinutes).toBe(0);
      expect(after.hours?.targetMinutes).toBe(48_000);
    });
  });

  it("changes the OJT start year and refuses another year", async () => {
    await withTestDatabase(async ({ db, run }) => {
      const seed = await seedMinimum(db);

      const updated = await run(
        setProgramOjtStart({
          actor: seed.adminActor,
          id: seed.programId,
          ojtStartYear: 4,
        })
      );

      const updatedYear = updated.ojtStartYear;

      const stored = await db.program.findUnique({
        where: { id: seed.programId },
      });

      expect([updatedYear, stored?.ojtStartYear]).toStrictEqual([4, 4]);

      const audit = await db.auditEvent.findMany({
        where: {
          action: "program.ojt_start_changed",
          targetId: seed.programId,
        },
      });

      expect({
        actorRole: audit[0]?.actorRole,
        count: audit.length,
        outcome: audit[0]?.outcome,
      }).toStrictEqual({ actorRole: "admin", count: 1, outcome: "success" });

      const invalid = await run(
        outcomeOf(
          setProgramOjtStart({
            actor: seed.adminActor,
            id: seed.programId,
            ojtStartYear: 5,
          })
        )
      );

      const invalidCode = invalid.code;

      const missing = await run(
        outcomeOf(
          setProgramOjtStart({
            actor: seed.adminActor,
            id: "no-such-program",
            ojtStartYear: 3,
          })
        )
      );

      const missingCode = missing.code;

      const unchanged = await db.program.findUnique({
        where: { id: seed.programId },
      });

      expect([invalidCode, missingCode, unchanged?.ojtStartYear]).toStrictEqual(
        ["VALIDATION", "NOT_FOUND", 4]
      );
    });
  });
});
