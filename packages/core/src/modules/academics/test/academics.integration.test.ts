import {
  createSection,
  listCourses,
  updateCourseHours,
  updateSection,
} from "@core/modules/academics/academics.public";
import type { CourseRow } from "@core/modules/academics/academics.public";
import {
  addHoliday,
  listHolidays,
  removeHoliday,
} from "@core/modules/academics/application/holidays";
import { countSchoolDays } from "@core/modules/academics/application/school-days";
import { setTermState } from "@core/modules/academics/application/terms";
import {
  seedAcademics,
  seedPlannedTerm,
} from "@core/test/harness/academics.fixture";
import { withTestDatabase } from "@core/test/harness/database";
import { seedMinimum } from "@core/test/harness/minimum.fixture";
import { Effect } from "effect";
import { describe, expect, it } from "vitest";

const day = (value: string) => new Date(`${value}T00:00:00.000Z`);

const codeOf = <A, E extends { code: string }, R>(
  effect: Effect.Effect<A, E, R>
) =>
  effect.pipe(
    Effect.match({
      onFailure: (error) => error.code,
      onSuccess: () => "done",
    })
  );

describe("OJT course and hours", () => {
  it("lists one OJT course for the program", async () => {
    await withTestDatabase(async ({ db, run }) => {
      const seed = await seedMinimum(db);

      const rows = await run(listCourses({ actor: seed.adminActor })).then(
        (courses: CourseRow[]) => courses
      );

      const course = rows.find((row) => row.id === seed.courseId);
      expect(course).toMatchObject({
        code: "OJT",
        defaultHours: 300,
        livePlacementCount: 0,
        name: "On-the-Job Training",
        programCode: "BSCE",
      });
    });
  });

  it("saves the hours and writes one audit row", async () => {
    await withTestDatabase(async ({ db, run }) => {
      const seed = await seedMinimum(db);

      await run(
        updateCourseHours({
          actor: seed.adminActor,
          hours: 480,
          id: seed.courseId,
        })
      );

      const course = await db.practicumCourse.findUnique({
        where: { id: seed.courseId },
      });

      expect(course?.defaultHours).toBe(480);

      const rows = await db.auditEvent.findMany({
        where: { targetId: seed.courseId, targetType: "course" },
      });

      expect(rows).toHaveLength(1);
      expect(rows[0]?.action).toBe("course.hours");
      expect(rows[0]?.outcome).toBe("done");
      expect(rows[0]?.metadata).toMatchObject({ defaultHours: 480 });
    });
  });

  it("refuses hours that are not a whole number", async () => {
    await withTestDatabase(async ({ db, run }) => {
      const seed = await seedMinimum(db);

      const result = await run(
        codeOf(
          updateCourseHours({
            actor: seed.adminActor,
            hours: 300.5,
            id: seed.courseId,
          })
        )
      );

      expect(result).toBe("VALIDATION");

      const course = await db.practicumCourse.findUnique({
        where: { id: seed.courseId },
      });

      expect(course?.defaultHours).toBe(300);
    });
  });
});

describe("section year check", () => {
  it("refuses a section year that differs from the program OJT year", async () => {
    await withTestDatabase(async ({ db, run }) => {
      const school = await seedAcademics(db);
      const seed = await seedMinimum(db);

      const result = await run(
        codeOf(
          createSection({
            actor: seed.adminActor,
            code: "BSCE4A",
            programCode: "bsce",
            termCode: school.termCode,
          })
        )
      );

      expect(result).toBe("VALIDATION");

      const rows = await db.section.findMany({
        where: { code: "BSCE4A", termId: school.termId },
      });

      expect(rows).toHaveLength(0);
    });
  });

  it("creates a section with the program OJT year", async () => {
    await withTestDatabase(async ({ db, run }) => {
      const school = await seedAcademics(db);
      const seed = await seedMinimum(db);

      const section = await run(
        createSection({
          actor: seed.adminActor,
          code: "BSCE3B",
          programCode: "bsce",
          termCode: school.termCode,
        })
      );

      expect(section.code).toBe("BSCE3B");
      const row = await db.section.findUnique({ where: { id: section.id } });
      expect(row?.yearLevel).toBe(3);
    });
  });

  it("refuses an edited section code with another year", async () => {
    await withTestDatabase(async ({ db, run }) => {
      const seed = await seedMinimum(db);

      const result = await run(
        codeOf(
          updateSection({
            actor: seed.adminActor,
            code: "BSCE4A",
            id: seed.sectionId,
          })
        )
      );

      expect(result).toBe("VALIDATION");

      const row = await db.section.findUnique({
        where: { id: seed.sectionId },
      });

      expect(row?.code).toBe("BSCE3A");
    });
  });
});

describe("term close and one active term", () => {
  it("closes a term, writes an audit row, and refuses to reopen it", async () => {
    await withTestDatabase(async ({ db, run }) => {
      const seed = await seedMinimum(db);

      await run(
        setTermState({
          actor: seed.adminActor,
          id: seed.termId,
          note: "The term ended.",
          state: "closed",
        })
      );

      const closed = await db.term.findUnique({ where: { id: seed.termId } });

      const audit = await db.auditEvent.findMany({
        select: { action: true, outcome: true, reason: true },
        where: { targetId: seed.termId, targetType: "term" },
      });

      expect({
        audit,
        closedState: closed?.state,
      }).toStrictEqual({
        audit: [
          { action: "term.state", outcome: "done", reason: "The term ended." },
        ],
        closedState: "closed",
      });

      const reopen = await run(
        codeOf(
          setTermState({
            actor: seed.adminActor,
            id: seed.termId,
            note: "",
            state: "active",
          })
        )
      );

      const stillClosed = await db.term.findUnique({
        where: { id: seed.termId },
      });

      expect({
        reopen,
        stillClosedState: stillClosed?.state,
      }).toStrictEqual({ reopen: "CONFLICT", stillClosedState: "closed" });
    });
  });

  it("blocks a second active term", async () => {
    await withTestDatabase(async ({ db, run }) => {
      const seed = await seedMinimum(db);

      const secondTermId = await seedPlannedTerm(
        db,
        seed.institutionId,
        "2027-2T1"
      );

      const result = await run(
        codeOf(
          setTermState({
            actor: seed.adminActor,
            id: secondTermId,
            note: "",
            state: "active",
          })
        )
      );

      expect(result).toBe("CONFLICT");
      const second = await db.term.findUnique({ where: { id: secondTermId } });
      expect(second?.state).toBe("planned");
    });
  });

  it("denies a term state change to a role without the grant", async () => {
    await withTestDatabase(async ({ db, run }) => {
      const seed = await seedMinimum(db);

      const result = await run(
        codeOf(
          setTermState({
            actor: seed.auditorActor,
            id: seed.termId,
            note: "",
            state: "closed",
          })
        )
      );

      expect(result).toBe("FORBIDDEN");

      const rows = await db.auditEvent.findMany({
        where: { actorId: seed.auditorActor.userId },
      });

      expect(rows).toHaveLength(1);
      expect(rows[0]?.outcome).toBe("denied");
      expect(rows[0]?.reason).toBe("no permission");
    });
  });
});

describe("holidays", () => {
  it("adds a holiday inside the term and writes an audit row", async () => {
    await withTestDatabase(async ({ db, run }) => {
      const seed = await seedMinimum(db);

      const { changed, holiday } = await run(
        addHoliday({
          actor: seed.adminActor,
          date: day("2026-11-04"),
          name: "School foundation day",
          termId: seed.termId,
        })
      );

      const rows = await run(
        listHolidays({ actor: seed.adminActor, termId: seed.termId })
      );

      expect({
        changed,
        holidays: rows.map((row) => ({ id: row.id, name: row.name })),
      }).toStrictEqual({
        changed: true,
        holidays: [{ id: holiday.id, name: "School foundation day" }],
      });

      const audit = await db.auditEvent.findMany({
        select: { action: true, outcome: true },
        where: { targetId: holiday.id, targetType: "holiday" },
      });

      expect(audit).toStrictEqual([{ action: "holiday.add", outcome: "done" }]);
    });
  });

  it("refuses a holiday outside the term", async () => {
    await withTestDatabase(async ({ db, run }) => {
      const seed = await seedMinimum(db);

      const result = await run(
        codeOf(
          addHoliday({
            actor: seed.adminActor,
            date: day("2027-01-05"),
            name: "Outside the term",
            termId: seed.termId,
          })
        )
      );

      expect(result).toBe("VALIDATION");

      const rows = await db.holiday.findMany({
        where: { termId: seed.termId },
      });

      expect(rows).toHaveLength(0);
    });
  });

  it("leaves an identical holiday unchanged and does not write a second audit row", async () => {
    await withTestDatabase(async ({ db, run }) => {
      const seed = await seedMinimum(db);

      const input = {
        actor: seed.adminActor,
        date: day("2026-11-04"),
        name: "School foundation day",
        termId: seed.termId,
      };

      await run(addHoliday(input));

      const retry = await run(
        addHoliday({ ...input, name: ` ${input.name} ` })
      );

      expect(retry).toMatchObject({
        changed: false,
        holiday: { name: input.name },
      });
      await expect(
        db.holiday.count({ where: { termId: seed.termId } })
      ).resolves.toBe(1);
      await expect(
        db.auditEvent.count({
          where: { action: "holiday.add", actorId: seed.adminActor.userId },
        })
      ).resolves.toBe(1);
    });
  });

  it("refuses a second holiday on the same date", async () => {
    await withTestDatabase(async ({ db, run }) => {
      const seed = await seedMinimum(db);

      await run(
        addHoliday({
          actor: seed.adminActor,
          date: day("2026-11-04"),
          name: "School foundation day",
          termId: seed.termId,
        })
      );

      const result = await run(
        codeOf(
          addHoliday({
            actor: seed.adminActor,
            date: day("2026-11-04"),
            name: "Second name",
            termId: seed.termId,
          })
        )
      );

      expect(result).toBe("CONFLICT");
    });
  });

  it("removes a holiday and writes an audit row", async () => {
    await withTestDatabase(async ({ db, run }) => {
      const seed = await seedMinimum(db);

      const { holiday } = await run(
        addHoliday({
          actor: seed.adminActor,
          date: day("2026-11-04"),
          name: "School foundation day",
          termId: seed.termId,
        })
      );

      await run(removeHoliday({ actor: seed.adminActor, id: holiday.id }));

      const rows = await db.holiday.findMany({
        where: { termId: seed.termId },
      });

      expect(rows).toHaveLength(0);

      const audit = await db.auditEvent.findMany({
        where: { action: "holiday.remove", targetId: holiday.id },
      });

      expect(audit).toHaveLength(1);
      expect(audit[0]?.outcome).toBe("done");
    });
  });
});

describe("school-day clock", () => {
  it("counts weekdays only", async () => {
    await withTestDatabase(async ({ db, run }) => {
      const seed = await seedMinimum(db);

      const total = await run(
        countSchoolDays({
          actor: seed.adminActor,
          from: day("2026-11-02"),
          to: day("2026-11-08"),
        })
      );

      expect(total).toBe(5);
    });
  });

  it("pauses on a holiday and a term break", async () => {
    await withTestDatabase(async ({ db, run }) => {
      const seed = await seedMinimum(db);
      await run(
        addHoliday({
          actor: seed.adminActor,
          date: day("2026-11-04"),
          name: "School foundation day",
          termId: seed.termId,
        })
      );

      const withHoliday = await run(
        countSchoolDays({
          actor: seed.adminActor,
          from: day("2026-11-02"),
          to: day("2026-11-06"),
        })
      );

      expect(withHoliday).toBe(4);

      const breakDays = await run(
        countSchoolDays({
          actor: seed.adminActor,
          from: day("2027-01-04"),
          to: day("2027-01-08"),
        })
      );

      expect(breakDays).toBe(0);
    });
  });
});

describe("permission guard on the academics use cases", () => {
  it("denies a section update to a role with no section update grant", async () => {
    await withTestDatabase(async ({ db, run }) => {
      const seed = await seedMinimum(db);

      const result = await run(
        codeOf(
          updateSection({
            actor: seed.adviserActor,
            code: "BSCE3B",
            id: seed.sectionId,
          })
        )
      );

      const rows = await db.auditEvent.findMany({
        select: {
          action: true,
          outcome: true,
          reason: true,
          targetId: true,
          targetType: true,
        },
        where: { actorId: seed.adviserActor.userId },
      });

      expect({ result, rows }).toStrictEqual({
        result: "FORBIDDEN",
        rows: [
          {
            action: "section.update",
            outcome: "denied",
            reason: "no permission",
            targetId: seed.sectionId,
            targetType: "section",
          },
        ],
      });

      const section = await db.section.findUnique({
        where: { id: seed.sectionId },
      });

      expect(section?.code).toBe("BSCE3A");
    });
  });
});
