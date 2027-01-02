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
  listProgramAdvisers,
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
  await db.orm.public.User.create({
    email: `${slug}@test.local`,
    givenName: name,
    institutionId: BigInt(institutionId),
    name,
    role: "adviser",
    slug,
    status: "active",
    surname: "Adviser",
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

      const stored = await db.orm.public.Section.where({ slug: created.id })
        .select("yearLevel")
        .first();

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

  it("counts section and program students, program advisers, and live placements without cross-term or cross-program leaks", async () => {
    await withTestDatabase(async ({ db, run }) => {
      const { actor, institutionId } = await seedAdmin(db);
      const term = await makeFirstTerm(run, actor);
      const secondTerm = await makeSecondTerm(run, actor);

      const termRow = await db.orm.public.AcademicTerm.where({
        slug: term.code,
      }).firstOrThrow();

      const secondTermRow = await db.orm.public.AcademicTerm.where({
        slug: secondTerm.code,
      }).firstOrThrow();

      const institution = BigInt(institutionId);

      const section = await makeBsceSection(run, actor, term.code);

      const sectionRow = await db.orm.public.Section.where({
        slug: section.id,
      }).firstOrThrow();

      const bsce = await db.orm.public.Program.where({
        slug: "bsce",
      }).firstOrThrow();

      const bsba = await db.orm.public.Program.where({
        slug: "bsba",
      }).firstOrThrow();

      const makeStudent = async (slug: string) =>
        await db.orm.public.User.create({
          email: `${slug}@test.local`,
          givenName: "Test",
          institutionId: institution,
          name: `Student ${slug}`,
          role: "student",
          slug,
          status: "active",
          surname: "Student",
        });

      const makeAdviser = async (slug: string) =>
        await db.orm.public.User.create({
          email: `${slug}@test.local`,
          givenName: "Test",
          institutionId: institution,
          name: `Adviser ${slug}`,
          role: "adviser",
          slug,
          status: "active",
          surname: "Adviser",
        });

      const inSection = await makeStudent("count-in-section");
      const inProgramOnly = await makeStudent("count-in-program");
      const withdrawn = await makeStudent("count-withdrawn");
      const otherTerm = await makeStudent("count-other-term");
      const otherProgram = await makeStudent("count-other-program");

      await db.orm.public.Enrollment.createAll([
        {
          programId: bsce.id,
          sectionId: sectionRow.id,
          slug: "count-enrollment-section",
          status: "enrolled" as const,
          studentId: inSection.id,
          termId: termRow.id,
          yearLevel: 3,
        },
        {
          programId: bsce.id,
          sectionId: null,
          slug: "count-enrollment-program",
          status: "enrolled" as const,
          studentId: inProgramOnly.id,
          termId: termRow.id,
          yearLevel: 3,
        },
        {
          programId: bsce.id,
          sectionId: sectionRow.id,
          slug: "count-enrollment-withdrawn",
          status: "withdrawn" as const,
          studentId: withdrawn.id,
          termId: termRow.id,
          yearLevel: 3,
        },
        {
          programId: bsce.id,
          sectionId: null,
          slug: "count-enrollment-other-term",
          status: "enrolled" as const,
          studentId: otherTerm.id,
          termId: secondTermRow.id,
          yearLevel: 3,
        },
        {
          programId: bsba.id,
          sectionId: null,
          slug: "count-enrollment-other-program",
          status: "enrolled" as const,
          studentId: otherProgram.id,
          termId: termRow.id,
          yearLevel: 4,
        },
      ]);

      const bsceAdviserOne = await makeAdviser("count-bsce-adviser-one");
      const bsceAdviserTwo = await makeAdviser("count-bsce-adviser-two");
      const bsbaAdviser = await makeAdviser("count-bsba-adviser");
      const sectionAdviser = await makeAdviser("count-section-adviser");

      await db.orm.public.AdviserAssignment.createAll([
        {
          adviserId: bsceAdviserOne.id,
          assignedById: BigInt(actor.userId),
          programId: bsce.id,
          sectionId: null,
          slug: "count-assign-bsce-one",
          status: "active" as const,
          termId: termRow.id,
        },
        {
          adviserId: bsceAdviserTwo.id,
          assignedById: BigInt(actor.userId),
          programId: bsce.id,
          sectionId: null,
          slug: "count-assign-bsce-two",
          status: "active" as const,
          termId: secondTermRow.id,
        },
        {
          adviserId: bsbaAdviser.id,
          assignedById: BigInt(actor.userId),
          programId: bsba.id,
          sectionId: null,
          slug: "count-assign-bsba",
          status: "active" as const,
          termId: termRow.id,
        },
        {
          adviserId: sectionAdviser.id,
          assignedById: BigInt(actor.userId),
          programId: null,
          sectionId: sectionRow.id,
          slug: "count-assign-section",
          status: "active" as const,
          termId: termRow.id,
        },
      ]);

      const company = await db.orm.public.Company.create({
        address: "Cebu City",
        contactEmail: "hr@counts.test",
        contactPhone: "032-123-4567",
        industry: "Engineering",
        institutionId: institution,
        registeredName: "Counts Company",
        slug: "counts-company",
        source: "employer_registered",
        status: "verified" as const,
      });

      await db.orm.public.Placement.createAll([
        {
          companyId: company.id,
          positionTitle: "OJT Intern",
          programId: bsce.id,
          requiredHoursSnapshot: bsce.requiredHoursDefault,
          slug: "count-placement-bsce-active",
          source: "internal" as const,
          status: "active" as const,
          studentId: inSection.id,
        },
        {
          companyId: company.id,
          positionTitle: "OJT Intern",
          programId: bsce.id,
          requiredHoursSnapshot: bsce.requiredHoursDefault,
          slug: "count-placement-bsce-inactive",
          source: "internal" as const,
          status: "inactive" as const,
          studentId: inProgramOnly.id,
        },
        {
          companyId: company.id,
          positionTitle: "OJT Intern",
          programId: bsba.id,
          requiredHoursSnapshot: bsba.requiredHoursDefault,
          slug: "count-placement-bsba-active",
          source: "internal" as const,
          status: "active" as const,
          studentId: otherProgram.id,
        },
      ]);

      const sectionCourses = await run(
        listSectionCourses({ actor, search: "" })
      );

      expect(
        Object.fromEntries(
          sectionCourses.map((row) => [
            row.id,
            {
              programCode: row.programCode,
              sectionCode: row.sectionCode,
              studentCount: row.studentCount,
              termCode: row.termCode,
            },
          ])
        )
      ).toStrictEqual({
        "count-assign-bsce-one": {
          programCode: "bsce",
          sectionCode: "All sections",
          studentCount: 2,
          termCode: term.code,
        },
        "count-assign-bsce-two": {
          programCode: "bsce",
          sectionCode: "All sections",
          studentCount: 1,
          termCode: secondTerm.code,
        },
        "count-assign-bsba": {
          programCode: "bsba",
          sectionCode: "All sections",
          studentCount: 1,
          termCode: term.code,
        },
        "count-assign-section": {
          programCode: "bsce",
          sectionCode: "BSCE3A",
          studentCount: 1,
          termCode: term.code,
        },
      });

      const programAdvisers = await run(listProgramAdvisers({ actor }));
      expect(
        Object.fromEntries(
          programAdvisers.map((row) => [
            row.id,
            {
              adviserName: row.adviserName,
              programCode: row.programCode,
              studentCount: row.studentCount,
              termCode: row.termCode,
            },
          ])
        )
      ).toStrictEqual({
        "count-assign-bsce-one": {
          adviserName: "Adviser count-bsce-adviser-one",
          programCode: "bsce",
          studentCount: 2,
          termCode: term.code,
        },
        "count-assign-bsce-two": {
          adviserName: "Adviser count-bsce-adviser-two",
          programCode: "bsce",
          studentCount: 1,
          termCode: secondTerm.code,
        },
        "count-assign-bsba": {
          adviserName: "Adviser count-bsba-adviser",
          programCode: "bsba",
          studentCount: 1,
          termCode: term.code,
        },
      });

      const courses = await run(listCourses({ actor }));
      expect(
        Object.fromEntries(
          courses
            .filter(
              (course) =>
                course.programCode === "bsce" || course.programCode === "bsba"
            )
            .map((course) => [course.programCode, course.livePlacementCount])
        )
      ).toStrictEqual({
        bsba: 1,
        bsce: 1,
      });
    });
  });

  it("keeps an existing program name and abbreviation when creating a section", async () => {
    await withTestDatabase(async ({ db, run }) => {
      const { actor } = await seedAdmin(db);
      const term = await makeFirstTerm(run, actor);

      await makeBsceSection(run, actor, term.code);

      await db.orm.public.Program.where({ slug: "bsce" }).updateFirst({
        abbreviation: "BSCE",
        name: "Bachelor of Science in Civil Engineering",
      });

      await run(
        createSection({
          actor,
          programCode: "bsce",
          sectionLetter: "b",
          termCode: term.code,
        })
      );

      const program = await db.orm.public.Program.where({ slug: "bsce" })
        .select("abbreviation", "name")
        .firstOrThrow();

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

      const storedAssignment = await db.orm.public.AdviserAssignment.where({
        slug: created.id,
      }).first();

      const storedProgram = await db.orm.public.Program.where({
        slug: "bsce",
      }).first();

      const storedTerm = await db.orm.public.AcademicTerm.where({
        slug: term.code,
      }).first();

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

  it("scopes academic section, course and adviser reads for Admin, assigned Advisers and own Students", async () => {
    await withTestDatabase(async ({ db, run }) => {
      const { actor, institutionId } = await seedAdmin(db);
      const term = await makeFirstTerm(run, actor);
      const secondTerm = await makeSecondTerm(run, actor);

      const termRow = await db.orm.public.AcademicTerm.where({
        slug: term.id,
      }).firstOrThrow();

      const secondTermRow = await db.orm.public.AcademicTerm.where({
        slug: secondTerm.id,
      }).firstOrThrow();

      const bsceSection = await makeBsceSection(run, actor, term.code);

      const otherBscSection = await run(
        createSection({
          actor,
          programCode: "bsce",
          sectionLetter: "b",
          termCode: term.code,
        })
      );

      const bsbaSection = await run(
        createSection({
          actor,
          programCode: "bsba",
          sectionLetter: "a",
          termCode: term.code,
        })
      );

      const secondTermSection = await makeBsceSection(
        run,
        actor,
        secondTerm.code
      );

      const bsceRow = await db.orm.public.Program.where({
        slug: "bsce",
      }).firstOrThrow();

      const bsbaRow = await db.orm.public.Program.where({
        slug: "bsba",
      }).firstOrThrow();

      const bsceSectionRow = await db.orm.public.Section.where({
        slug: bsceSection.id,
      }).firstOrThrow();

      const bsceAdviser = await seedAdviser(
        db,
        institutionId,
        "scope-bsce-adviser",
        "Bea Bsce"
      );

      const bsbaAdviser = await seedAdviser(
        db,
        institutionId,
        "scope-bsba-adviser",
        "Ben Bsba"
      );

      await db.orm.public.AdviserAssignment.createAll([
        {
          adviserId: bsceAdviser.id,
          assignedById: BigInt(actor.userId),
          programId: bsceRow.id,
          slug: "scope-bsce-owner",
          status: "active",
          termId: termRow.id,
        },
        {
          adviserId: bsbaAdviser.id,
          assignedById: BigInt(actor.userId),
          programId: bsbaRow.id,
          slug: "scope-bsba-owner",
          status: "active",
          termId: termRow.id,
        },
      ]);

      const bsceCourse = await run(
        createSectionCourse({
          actor,
          adviserId: String(bsceAdviser.id),
          courseCode: "OJT",
          sectionId: bsceSection.id,
        })
      );

      const bsbaCourse = await run(
        createSectionCourse({
          actor,
          adviserId: String(bsbaAdviser.id),
          courseCode: "OJT",
          sectionId: bsbaSection.id,
        })
      );

      const secondTermCourse = await db.orm.public.AdviserAssignment.create({
        adviserId: bsbaAdviser.id,
        assignedById: BigInt(actor.userId),
        programId: bsceRow.id,
        slug: "scope-second-term-course",
        status: "active",
        termId: secondTermRow.id,
      });

      const seedStudent = async (input: {
        name: string;
        slug: string;
        studentCode: string;
      }) => {
        const user = await db.orm.public.User.create({
          email: `${input.slug}@test.local`,
          givenName: input.name,
          institutionId: BigInt(institutionId),
          name: input.name,
          role: "student",
          slug: input.slug,
          status: "active",
          surname: "Student",
        });

        await db.orm.public.StudentProfile.create({
          studentId: input.studentCode,
          userId: user.id,
        });

        return user;
      };

      const ownStudent = await seedStudent({
        name: "Owen Own",
        slug: "scope-own-student",
        studentCode: "20270001",
      });

      const otherStudent = await seedStudent({
        name: "Ollie Other",
        slug: "scope-other-student",
        studentCode: "20270002",
      });

      await db.orm.public.Enrollment.createAll([
        {
          programId: bsceRow.id,
          sectionId: bsceSectionRow.id,
          slug: "scope-own-enrollment",
          status: "enrolled",
          studentId: ownStudent.id,
          termId: termRow.id,
          yearLevel: 3,
        },
        {
          programId: bsceRow.id,
          sectionId: bsceSectionRow.id,
          slug: "scope-other-enrollment",
          status: "enrolled",
          studentId: otherStudent.id,
          termId: termRow.id,
          yearLevel: 3,
        },
      ]);

      const makeActor = (
        user: { id: bigint; slug: string },
        role: Actor["role"]
      ) =>
        ({
          assignmentId: user.slug,
          role,
          scopeId: institutionId,
          scopeType: "institution",
          userId: String(user.id),
        }) satisfies Actor;

      const bsceAdviserActor = makeActor(bsceAdviser, "adviser");
      const ownStudentActor = makeActor(ownStudent, "student");

      const representative = await db.orm.public.User.create({
        email: "scope-representative@test.local",
        givenName: "Ria",
        institutionId: BigInt(institutionId),
        name: "Ria Representative",
        role: "company_representative",
        slug: "scope-representative",
        status: "active",
        surname: "Rep",
      });

      const auditor = await db.orm.public.User.create({
        email: "scope-auditor@test.local",
        givenName: "Ari",
        institutionId: BigInt(institutionId),
        name: "Ari Auditor",
        role: "auditor",
        slug: "scope-auditor",
        status: "active",
        surname: "Audit",
      });

      const representativeActor = makeActor(
        representative,
        "company_representative"
      );

      const auditorActor = makeActor(auditor, "auditor");

      const adminSection = await run(getSection({ actor, id: bsceSection.id }));

      const adminSections = await run(
        listSections({
          actor,
          archive: "all",
          programCode: "",
          search: "",
          termCode: "",
        })
      );

      const adminCourses = await run(listSectionCourses({ actor, search: "" }));
      const adminAdvisers = await run(listAdvisers({ actor }));
      const adminProgramAdvisers = await run(listProgramAdvisers({ actor }));

      const adviserOwnSection = await run(
        getSection({ actor: bsceAdviserActor, id: bsceSection.id })
      );

      const adviserOtherProgramSection = await run(
        outcomeOf(getSection({ actor: bsceAdviserActor, id: bsbaSection.id }))
      );

      const adviserOtherTermSection = await run(
        outcomeOf(
          getSection({
            actor: bsceAdviserActor,
            id: secondTermSection.id,
          })
        )
      );

      const adviserOwnCourse = await run(
        getSectionCourse({ actor: bsceAdviserActor, id: bsceCourse.id })
      );

      const adviserOtherProgramCourse = await run(
        outcomeOf(
          getSectionCourse({ actor: bsceAdviserActor, id: bsbaCourse.id })
        )
      );

      const adviserOtherTermCourse = await run(
        outcomeOf(
          getSectionCourse({
            actor: bsceAdviserActor,
            id: secondTermCourse.slug,
          })
        )
      );

      const adviserSections = await run(
        listSections({
          actor: bsceAdviserActor,
          archive: "all",
          programCode: "",
          search: "",
          termCode: "",
        })
      );

      const adviserCourses = await run(
        listSectionCourses({ actor: bsceAdviserActor, search: "" })
      );

      const adviserAdvisers = await run(
        listAdvisers({ actor: bsceAdviserActor })
      );

      const adviserProgramAdvisers = await run(
        listProgramAdvisers({ actor: bsceAdviserActor })
      );

      const studentOwnSection = await run(
        getSection({ actor: ownStudentActor, id: bsceSection.id })
      );

      const studentOtherSection = await run(
        outcomeOf(
          getSection({ actor: ownStudentActor, id: otherBscSection.id })
        )
      );

      const studentOtherProgramSection = await run(
        outcomeOf(getSection({ actor: ownStudentActor, id: bsbaSection.id }))
      );

      const studentOwnCourse = await run(
        getSectionCourse({ actor: ownStudentActor, id: bsceCourse.id })
      );

      const studentOtherCourse = await run(
        outcomeOf(
          getSectionCourse({ actor: ownStudentActor, id: bsbaCourse.id })
        )
      );

      const studentSections = await run(
        listSections({
          actor: ownStudentActor,
          archive: "all",
          programCode: "",
          search: "",
          termCode: "",
        })
      );

      const studentCourses = await run(
        listSectionCourses({ actor: ownStudentActor, search: "" })
      );

      const studentAdvisers = await run(
        outcomeOf(listAdvisers({ actor: ownStudentActor }))
      );

      const studentProgramAdvisers = await run(
        outcomeOf(listProgramAdvisers({ actor: ownStudentActor }))
      );

      const representativeSection = await run(
        outcomeOf(
          getSection({ actor: representativeActor, id: bsceSection.id })
        )
      );

      const auditorSections = await run(
        outcomeOf(
          listSections({
            actor: auditorActor,
            archive: "all",
            programCode: "",
            search: "",
            termCode: "",
          })
        )
      );

      const forbidden = {
        code: "FORBIDDEN",
        message: "You do not have permission for this action.",
      };

      const adviserForbidden = {
        code: "FORBIDDEN",
        message:
          "Your adviser access covers only your assigned program and term.",
      };

      expect({
        adminAdviserIds: adminAdvisers.map((row) => row.id).toSorted(),
        adminCourseIds: adminCourses.map((row) => row.id).toSorted(),
        adminProgramAdviserIds: adminProgramAdvisers
          .map((row) => row.id)
          .toSorted(),
        adminRosterIds: adminSection?.students
          .map((row) => row.studentId)
          .toSorted(),
        adminSectionIds: adminSections.map((row) => row.id).toSorted(),
        adviserAdviserIds: adviserAdvisers.map((row) => row.id),
        adviserCourseIds: adviserCourses.map((row) => row.id),
        adviserOwnCourse:
          adviserOwnCourse === null
            ? null
            : {
                id: adviserOwnCourse.id,
                programCode: adviserOwnCourse.programCode,
                termCode: adviserOwnCourse.termCode,
              },
        adviserOtherProgramCourse,
        adviserOtherProgramSection,
        adviserOtherTermCourse,
        adviserOtherTermSection,
        adviserOwnSectionRosterIds: adviserOwnSection?.students
          .map((row) => row.studentId)
          .toSorted(),
        adviserProgramAdviserIds: adviserProgramAdvisers.map((row) => row.id),
        adviserSectionIds: adviserSections.map((row) => row.id).toSorted(),
        auditorSections,
        representativeSection,
        studentAdvisers,
        studentCourses: studentCourses.map((row) => row.id),
        studentOtherCourse,
        studentOtherProgramSection,
        studentOtherSection,
        studentOwnCourseRoster: studentOwnCourse?.students,
        studentOwnSectionRoster: studentOwnSection?.students,
        studentProgramAdvisers,
        studentSectionIds: studentSections.map((row) => row.id),
      }).toStrictEqual({
        adminAdviserIds: [
          String(bsceAdviser.id),
          String(bsbaAdviser.id),
        ].toSorted(),
        adminCourseIds: [
          bsceCourse.id,
          bsbaCourse.id,
          secondTermCourse.slug,
        ].toSorted(),
        adminProgramAdviserIds: [
          "scope-bsce-owner",
          "scope-bsba-owner",
          "scope-second-term-course",
        ].toSorted(),
        adminRosterIds: ["20270001", "20270002"],
        adminSectionIds: [
          bsceSection.id,
          otherBscSection.id,
          bsbaSection.id,
          secondTermSection.id,
        ].toSorted(),
        adviserAdviserIds: [String(bsceAdviser.id)],
        adviserCourseIds: [bsceCourse.id],
        adviserOwnCourse: {
          id: bsceCourse.id,
          programCode: "bsce",
          termCode: term.code,
        },
        adviserOtherProgramCourse: adviserForbidden,
        adviserOtherProgramSection: adviserForbidden,
        adviserOtherTermCourse: adviserForbidden,
        adviserOtherTermSection: adviserForbidden,
        adviserOwnSectionRosterIds: ["20270001", "20270002"],
        adviserProgramAdviserIds: ["scope-bsce-owner"],
        adviserSectionIds: [bsceSection.id, otherBscSection.id].toSorted(),
        auditorSections: forbidden,
        representativeSection: forbidden,
        studentAdvisers: forbidden,
        studentCourses: [bsceCourse.id],
        studentOtherCourse: forbidden,
        studentOtherProgramSection: forbidden,
        studentOtherSection: forbidden,
        studentOwnCourseRoster: [],
        studentOwnSectionRoster: [],
        studentProgramAdvisers: forbidden,
        studentSectionIds: [bsceSection.id],
      });
    });
  });
});
