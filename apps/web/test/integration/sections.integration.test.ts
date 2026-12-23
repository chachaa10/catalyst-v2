import {
  archiveSectionCourse,
  createSection,
  createSectionCourse,
  createSectionSchema,
  createTerm,
  getSection,
  getSectionCourse,
  listAdvisers,
  listCourses,
  listPrograms,
  listSectionCourses,
  listSections,
  reassignAdviser,
  restoreSectionCourse,
  setProgramOjtStart,
  updateCourseHours,
  updateSection,
} from "@catalyst-v2/core/academics";
import type { Actor } from "@catalyst-v2/core/identity";
import type { Database } from "@catalyst-v2/db";
import { Schema } from "effect";
import { afterAll, describe, expect, it } from "vite-plus/test";

import {
  closeTestDatabase,
  outcomeOf,
  seedAdmin,
  withTestDatabase,
} from "./harness";
import type { TestSuite } from "./harness";

type Run = TestSuite["run"];

const makeFirstTerm = async (run: Run, actor: Actor) =>
  await run(
    createTerm({
      actor,
      endsAt: "2027-12-18",
      semester: "first",
      startsAt: "2027-08-16",
      state: "planned",
    })
  );

const makeSecondTerm = async (run: Run, actor: Actor) =>
  await run(
    createTerm({
      actor,
      endsAt: "2029-05-31",
      semester: "second",
      startsAt: "2029-01-16",
      state: "planned",
    })
  );

const makeBsceSection = async (run: Run, actor: Actor, termCode: string) =>
  await run(
    createSection({
      actor,
      programCode: "bsce",
      sectionLetter: "a",
      termCode,
    })
  );

const seedAdviser = async (
  db: Database,
  institutionId: string,
  slug: string,
  name: string
) =>
  await db.user.create({
    data: {
      email: `${slug}@test.local`,
      givenName: name,
      institutionId: BigInt(institutionId),
      name,
      role: "adviser",
      slug,
      status: "active",
      surname: "Adviser",
    },
  });

describe("sections, section courses, and course and program settings through the academics facade", () => {
  afterAll(async () => {
    await closeTestDatabase();
  });

  it("creates a BSCE section with the generated BSCE3A code and year level 3 and reads it back by list and by id", async () => {
    await withTestDatabase(async ({ db, run }) => {
      const { actor } = await seedAdmin(db);
      const term = await makeFirstTerm(run, actor);

      const created = await makeBsceSection(run, actor, term.code);

      expect({
        code: created.code,
        programCode: created.programCode,
        termCode: created.termCode,
      }).toStrictEqual({
        code: "BSCE3A",
        programCode: "bsce",
        termCode: term.code,
      });

      const stored = await db.section.findFirst({
        select: { yearLevel: true },
        where: { slug: created.id },
      });

      expect(stored?.yearLevel).toBe(3);

      const rows = await run(
        listSections({
          actor,
          archive: "all",
          programCode: "bsce",
          search: "BSCE3A",
          termCode: term.code,
        })
      );

      expect(rows.map((row) => ({ code: row.code, id: row.id }))).toStrictEqual(
        [{ code: "BSCE3A", id: created.id }]
      );

      const detail = await run(getSection({ actor, id: created.id }));
      expect({
        code: detail?.code,
        id: detail?.id,
        programCode: detail?.programCode,
        termCode: detail?.termCode,
      }).toStrictEqual({
        code: "BSCE3A",
        id: created.id,
        programCode: "bsce",
        termCode: term.code,
      });
    });
  });

  it("keeps an existing program name and abbreviation when creating a section", async () => {
    await withTestDatabase(async ({ db, run }) => {
      const { actor } = await seedAdmin(db);
      const term = await makeFirstTerm(run, actor);

      await makeBsceSection(run, actor, term.code);

      await db.program.update({
        data: {
          abbreviation: "BSCE",
          name: "Bachelor of Science in Civil Engineering",
        },
        where: { slug: "bsce" },
      });

      await run(
        createSection({
          actor,
          programCode: "bsce",
          sectionLetter: "b",
          termCode: term.code,
        })
      );

      const program = await db.program.findUniqueOrThrow({
        select: { abbreviation: true, name: true },
        where: { slug: "bsce" },
      });

      expect(program).toStrictEqual({
        abbreviation: "BSCE",
        name: "Bachelor of Science in Civil Engineering",
      });
    });
  });

  it("rejects a duplicate letter for the same program and term and allows the same letter in a different term", async () => {
    await withTestDatabase(async ({ db, run }) => {
      const { actor } = await seedAdmin(db);
      const term = await makeFirstTerm(run, actor);
      const created = await makeBsceSection(run, actor, term.code);

      const outcome = await run(
        outcomeOf(
          createSection({
            actor,
            programCode: "bsce",
            sectionLetter: "a",
            termCode: term.code,
          })
        )
      );

      expect(outcome).toStrictEqual({
        code: "VALIDATION",
        message:
          "Section BSCE3A already exists for this program and term. Choose another letter.",
      });

      const rows = await run(
        listSections({
          actor,
          archive: "all",
          programCode: "bsce",
          search: "BSCE3A",
          termCode: term.code,
        })
      );

      expect(rows.map((row) => row.id)).toStrictEqual([created.id]);

      const secondTerm = await makeSecondTerm(run, actor);
      const otherTerm = await makeBsceSection(run, actor, secondTerm.code);

      expect({
        code: otherTerm.code,
        idIsNew: otherTerm.id !== created.id,
        termCode: otherTerm.termCode,
      }).toStrictEqual({
        code: "BSCE3A",
        idIsNew: true,
        termCode: secondTerm.code,
      });
    });
  });

  it("rejects a section letter outside A-Z at the createSectionSchema layer and accepts a single letter", () => {
    for (const sectionLetter of ["1", "AB", "", "-", " a "]) {
      const decoded = Schema.decodeResult(createSectionSchema)({
        programCode: "bsce",
        sectionLetter,
        termCode: "2027-1",
      });

      expect(decoded._tag).toBe("Failure");
    }

    const accepted = Schema.decodeResult(createSectionSchema)({
      programCode: "bsce",
      sectionLetter: "a",
      termCode: "2027-1",
    });

    const acceptedValue = accepted._tag === "Success" ? accepted.success : null;

    expect({
      tag: accepted._tag,
      value: acceptedValue,
    }).toStrictEqual({
      tag: "Success",
      value: {
        programCode: "bsce",
        sectionLetter: "a",
        termCode: "2027-1",
      },
    });
  });

  it("rejects an invalid section letter when createSection is called directly and stores no section", async () => {
    await withTestDatabase(async ({ db, run }) => {
      const { actor } = await seedAdmin(db);
      const term = await makeFirstTerm(run, actor);

      const assertRejected = async (sectionLetter: string) => {
        const outcome = await run(
          outcomeOf(
            createSection({
              actor,
              programCode: "bsce",
              sectionLetter,
              termCode: term.code,
            })
          )
        );

        expect(outcome).toStrictEqual({
          code: "VALIDATION",
          message: "Choose a section letter from A to Z.",
        });

        const rows = await run(
          listSections({
            actor,
            archive: "all",
            programCode: "bsce",
            search: "",
            termCode: term.code,
          })
        );

        expect(rows).toStrictEqual([]);
      };

      await assertRejected("1");
      await assertRejected("AB");
    });
  });

  it("updates a section code and rejects an update that duplicates another section code", async () => {
    await withTestDatabase(async ({ db, run }) => {
      const { actor } = await seedAdmin(db);
      const term = await makeFirstTerm(run, actor);
      const first = await makeBsceSection(run, actor, term.code);

      const second = await run(
        createSection({
          actor,
          programCode: "bsce",
          sectionLetter: "b",
          termCode: term.code,
        })
      );

      expect(second.code).toBe("BSCE3B");

      const updated = await run(
        updateSection({ actor, code: "bsce3c", id: second.id })
      );

      expect({ code: updated.code, id: updated.id }).toStrictEqual({
        code: "BSCE3C",
        id: second.id,
      });

      const readBack = await run(getSection({ actor, id: second.id }));
      expect(readBack?.code).toBe("BSCE3C");

      const outcome = await run(
        outcomeOf(updateSection({ actor, code: "BSCE3A", id: second.id }))
      );

      expect(outcome).toStrictEqual({
        code: "CONFLICT",
        message: "A section with this code already exists.",
      });

      const unchanged = await run(getSection({ actor, id: second.id }));

      expect({ first: first.code, unchanged: unchanged?.code }).toStrictEqual({
        first: "BSCE3A",
        unchanged: "BSCE3C",
      });
    });
  });

  it("creates a section course, reassigns the adviser, and hides then restores an archived section course", async () => {
    await withTestDatabase(async ({ db, run }) => {
      const { actor, institutionId } = await seedAdmin(db);
      const term = await makeFirstTerm(run, actor);
      const section = await makeBsceSection(run, actor, term.code);

      const firstAdviser = await seedAdviser(
        db,
        institutionId,
        "test-adviser-one",
        "Ana Adviser"
      );

      const secondAdviser = await seedAdviser(
        db,
        institutionId,
        "test-adviser-two",
        "Ben Adviser"
      );

      const advisers = await run(listAdvisers({ actor }));

      expect(advisers.map((adviser) => adviser.id)).toStrictEqual([
        String(firstAdviser.id),
        String(secondAdviser.id),
      ]);

      const created = await run(
        createSectionCourse({
          actor,
          adviserId: String(firstAdviser.id),
          courseCode: "OJT",
          sectionId: section.id,
        })
      );

      const storedAssignment = await db.adviserAssignment.findUnique({
        where: { slug: created.id },
      });

      const storedProgram = await db.program.findFirst({
        where: { slug: "bsce" },
      });

      const storedTerm = await db.academicTerm.findFirst({
        where: { slug: term.code },
      });

      expect({
        adviserId: created.adviserId,
        adviserName: created.adviserName,
        archivedAt: created.archivedAt,
        courseCode: created.courseCode,
        programCode: created.programCode,
        sectionCode: created.sectionCode,
        sectionId: created.sectionId,
        termCode: created.termCode,
        storedProgramId: storedAssignment?.programId?.toString(),
        storedSectionId: storedAssignment?.sectionId,
        storedTermId: storedAssignment?.termId?.toString(),
      }).toStrictEqual({
        adviserId: String(firstAdviser.id),
        adviserName: "Ana Adviser",
        archivedAt: null,
        courseCode: "OJT",
        programCode: "bsce",
        sectionCode: "All sections",
        sectionId: "",
        termCode: term.code,
        storedProgramId: storedProgram?.id.toString(),
        storedSectionId: null,
        storedTermId: storedTerm?.id.toString(),
      });

      const listed = await run(listSectionCourses({ actor, search: "bsce" }));

      const reassigned = await run(
        reassignAdviser({
          actor,
          adviserId: String(secondAdviser.id),
          id: created.id,
          reason: "Coverage change.",
        })
      );

      const readBack = await run(
        getSectionCourse({ actor, id: reassigned.id })
      );

      expect({
        adviserId: reassigned.adviserId,
        adviserName: reassigned.adviserName,
        idIsNew: reassigned.id !== created.id,
        listed: listed.map((row) => row.id),
        readBackAdviserId: readBack?.adviserId,
        readBackId: readBack?.id,
        sectionCode: reassigned.sectionCode,
      }).toStrictEqual({
        adviserId: String(secondAdviser.id),
        adviserName: "Ben Adviser",
        idIsNew: true,
        listed: [created.id],
        readBackAdviserId: String(secondAdviser.id),
        readBackId: reassigned.id,
        sectionCode: "All sections",
      });

      const archived = await run(
        archiveSectionCourse({
          actor,
          id: reassigned.id,
          reason: "Course closed.",
        })
      );

      const afterArchiveList = await run(
        listSectionCourses({ actor, search: "bsce" })
      );

      const archivedDetail = await run(
        getSectionCourse({ actor, id: reassigned.id })
      );

      expect({
        archivedAtIsDate: archived.archivedAt instanceof Date,
        detailArchivedAtIsDate: archivedDetail?.archivedAt instanceof Date,
        listIncludes: afterArchiveList.map((row) => row.id),
      }).toStrictEqual({
        archivedAtIsDate: true,
        detailArchivedAtIsDate: true,
        listIncludes: [],
      });

      const restored = await run(
        restoreSectionCourse({
          actor,
          id: reassigned.id,
          reason: "Course reopened.",
        })
      );

      const afterRestoreList = await run(
        listSectionCourses({ actor, search: "bsce" })
      );

      expect({
        adviserId: restored.adviserId,
        archivedAt: restored.archivedAt,
        id: restored.id,
        listIncludes: afterRestoreList.map((row) => row.id),
      }).toStrictEqual({
        adviserId: String(secondAdviser.id),
        archivedAt: null,
        id: reassigned.id,
        listIncludes: [reassigned.id],
      });
    });
  });

  it("updates course hours and reads the new default hours back from the course list", async () => {
    await withTestDatabase(async ({ db, run }) => {
      const { actor } = await seedAdmin(db);
      const term = await makeFirstTerm(run, actor);
      await makeBsceSection(run, actor, term.code);

      const before = await run(listCourses({ actor }));
      expect(
        before
          .filter((course) => course.programCode === "bsba")
          .map((course) => course.defaultHours)
      ).toStrictEqual([300]);

      const updated = await run(
        updateCourseHours({ actor, hours: 480, id: "bsba" })
      );

      expect({
        code: updated.code,
        defaultHours: updated.defaultHours,
        id: updated.id,
        programCode: updated.programCode,
      }).toStrictEqual({
        code: "OJT",
        defaultHours: 480,
        id: "bsba",
        programCode: "bsba",
      });

      const after = await run(listCourses({ actor }));
      expect(
        after
          .filter((course) => course.programCode === "bsba")
          .map((course) => ({
            code: course.code,
            defaultHours: course.defaultHours,
          }))
      ).toStrictEqual([{ code: "OJT", defaultHours: 480 }]);
    });
  });

  it("changes a non-BSCE program OJT start year from 4 to 3 even when a section exists at year 4 and generates new sections at the new year", async () => {
    await withTestDatabase(async ({ db, run }) => {
      const { actor } = await seedAdmin(db);
      const term = await makeFirstTerm(run, actor);

      const existing = await run(
        createSection({
          actor,
          programCode: "bsba",
          sectionLetter: "a",
          termCode: term.code,
        })
      );

      const programsBefore = await run(listPrograms({ actor }));

      expect({
        existing: existing.code,
        programsBefore: programsBefore
          .filter((program) => program.code === "bsba")
          .map((program) => program.ojtStartYear),
      }).toStrictEqual({
        existing: "BSBA4A",
        programsBefore: [4],
      });

      const changed = await run(
        setProgramOjtStart({ actor, id: "bsba", ojtStartYear: 3 })
      );

      const programsAfter = await run(listPrograms({ actor }));

      expect({
        changedCode: changed.code,
        changedId: changed.id,
        changedOjtStartYear: changed.ojtStartYear,
        programsAfter: programsAfter
          .filter((program) => program.code === "bsba")
          .map((program) => program.ojtStartYear),
      }).toStrictEqual({
        changedCode: "bsba",
        changedId: "bsba",
        changedOjtStartYear: 3,
        programsAfter: [3],
      });

      const oldSection = await run(getSection({ actor, id: existing.id }));

      const courses = await run(listCourses({ actor }));

      const next = await run(
        createSection({
          actor,
          programCode: "bsba",
          sectionLetter: "b",
          termCode: term.code,
        })
      );

      expect({
        courses: courses
          .filter((course) => course.programCode === "bsba")
          .map((course) => course.id),
        next: next.code,
        oldSection: oldSection?.code,
      }).toStrictEqual({
        courses: ["bsba"],
        next: "BSBA3B",
        oldSection: "BSBA4A",
      });
    });
  });
});
