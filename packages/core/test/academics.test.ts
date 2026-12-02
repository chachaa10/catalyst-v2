import { Effect } from "effect";
import { describe, expect, it } from "vitest";

import {
  createSection,
  listCourses,
  updateCourseHours,
  updateSection,
} from "../src/modules/academics/academics.public";
import {
  addHoliday,
  listHolidays,
  removeHoliday,
} from "../src/modules/academics/application/holidays";
import { countSchoolDays } from "../src/modules/academics/application/school-days";
import { setTermState } from "../src/modules/academics/application/terms";
import { seedAcademics, seedPlannedTerm } from "./harness/academics-fixtures";
import { withTestDatabase } from "./harness/database";
import { seedMinimum } from "./harness/fixtures";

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
  it("lists one OJT course for the program", () =>
    withTestDatabase(async ({ db, run }) => {
      const seed = await seedMinimum(db);

      const rows = await run(listCourses({ actor: seed.adminActor }));

      const course = rows.find((row) => row.id === seed.courseId);
      expect(course).toMatchObject({
        code: "OJT",
        defaultHours: 300,
        name: "On-the-Job Training",
        programCode: "BSCE",
      });
    }));

  it("saves the hours and writes one audit row", () =>
    withTestDatabase(async ({ db, run }) => {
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
    }));

  it("refuses hours that are not a whole number", () =>
    withTestDatabase(async ({ db, run }) => {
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
    }));
});

describe("section year check", () => {
  it("refuses a section year that differs from the program OJT year", () =>
    withTestDatabase(async ({ db, run }) => {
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
    }));

  it("creates a section with the program OJT year", () =>
    withTestDatabase(async ({ db, run }) => {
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
    }));

  it("refuses an edited section code with another year", () =>
    withTestDatabase(async ({ db, run }) => {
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
    }));
});

describe("term close and one active term", () => {
  it("closes a term, writes an audit row, and refuses to reopen it", () =>
    withTestDatabase(async ({ db, run }) => {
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
      expect(closed?.state).toBe("closed");

      const audit = await db.auditEvent.findMany({
        where: { targetId: seed.termId, targetType: "term" },
      });
      expect(audit).toHaveLength(1);
      expect(audit[0]?.action).toBe("term.state");
      expect(audit[0]?.outcome).toBe("done");
      expect(audit[0]?.reason).toBe("The term ended.");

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

      expect(reopen).toBe("CONFLICT");
      const stillClosed = await db.term.findUnique({
        where: { id: seed.termId },
      });
      expect(stillClosed?.state).toBe("closed");
    }));

  it("blocks a second active term", () =>
    withTestDatabase(async ({ db, run }) => {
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
    }));

  it("denies a term state change to a role without the grant", () =>
    withTestDatabase(async ({ db, run }) => {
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
    }));
});

describe("holidays", () => {
  it("adds a holiday inside the term and writes an audit row", () =>
    withTestDatabase(async ({ db, run }) => {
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
      expect(changed).toBe(true);
      expect(rows).toHaveLength(1);
      expect(rows[0]?.id).toBe(holiday.id);
      expect(rows[0]?.name).toBe("School foundation day");

      const audit = await db.auditEvent.findMany({
        where: { targetId: holiday.id, targetType: "holiday" },
      });
      expect(audit).toHaveLength(1);
      expect(audit[0]?.action).toBe("holiday.add");
      expect(audit[0]?.outcome).toBe("done");
    }));

  it("refuses a holiday outside the term", () =>
    withTestDatabase(async ({ db, run }) => {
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
    }));

  it("leaves an identical holiday unchanged and does not write a second audit row", () =>
    withTestDatabase(async ({ db, run }) => {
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
      expect(await db.holiday.count({ where: { termId: seed.termId } })).toBe(
        1
      );
      expect(
        await db.auditEvent.count({
          where: { action: "holiday.add", actorId: seed.adminActor.userId },
        })
      ).toBe(1);
    }));

  it("refuses a second holiday on the same date", () =>
    withTestDatabase(async ({ db, run }) => {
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
    }));

  it("removes a holiday and writes an audit row", () =>
    withTestDatabase(async ({ db, run }) => {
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
    }));
});

describe("school-day clock", () => {
  it("counts weekdays only", () =>
    withTestDatabase(async ({ db, run }) => {
      const seed = await seedMinimum(db);

      const total = await run(
        countSchoolDays({
          actor: seed.adminActor,
          from: day("2026-11-02"),
          to: day("2026-11-08"),
        })
      );

      expect(total).toBe(5);
    }));

  it("pauses on a holiday and a term break", () =>
    withTestDatabase(async ({ db, run }) => {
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
    }));
});

describe("permission guard on the academics use cases", () => {
  it("denies a section update to a role with no section update grant", () =>
    withTestDatabase(async ({ db, run }) => {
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

      expect(result).toBe("FORBIDDEN");
      const rows = await db.auditEvent.findMany({
        where: { actorId: seed.adviserActor.userId },
      });
      expect(rows).toHaveLength(1);
      expect(rows[0]?.action).toBe("section.update");
      expect(rows[0]?.outcome).toBe("denied");
      expect(rows[0]?.reason).toBe("no permission");
      expect(rows[0]?.targetId).toBe(seed.sectionId);
      expect(rows[0]?.targetType).toBe("section");

      const section = await db.section.findUnique({
        where: { id: seed.sectionId },
      });
      expect(section?.code).toBe("BSCE3A");
    }));
});
