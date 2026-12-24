import {
  createSection,
  createSectionCourse,
  createTerm,
  listAdvisers,
} from "@catalyst-v2/core/academics";
import {
  activateInvitation,
  dispatchInvitation,
} from "@catalyst-v2/core/identity";
import type { AppServices } from "@catalyst-v2/core/layers";
import {
  StudentConflictError,
  StudentValidationError,
  createStudentAccounts,
  csvColumns,
  getStudent,
  importStudents,
  listStudentOptions,
  listStudents,
  previewStudentImport,
  saveStudent,
} from "@catalyst-v2/core/students";
import { Effect } from "effect";
import { afterAll, describe, expect, it } from "vite-plus/test";

import {
  closeTestDatabase,
  outcomeOf,
  seedAdmin,
  withTestDatabase,
} from "./harness";
import type { TestSuite } from "./harness";

const mustFind = <T>(value: T | undefined, label: string) => {
  if (value === undefined) {
    throw new Error(`Missing ${label}.`);
  }

  return value;
};

const setupPrerequisites = async (suite: TestSuite) => {
  const { actor, institutionId } = await seedAdmin(suite.db);

  const adviserUser = await suite.db.user.create({
    data: {
      email: "ada-adviser@test.local",
      givenName: "Ada",
      institutionId: BigInt(institutionId),
      name: "Ada Adviser",
      role: "adviser",
      slug: "test-adviser",
      status: "active",
      surname: "Adviser",
    },
  });

  const term = await suite.run(
    createTerm({
      actor,
      endsAt: "2027-12-18",
      semester: "first",
      startsAt: "2027-08-16",
      state: "planned",
    })
  );

  const bsceSection = await suite.run(
    createSection({
      actor,
      programCode: "bsce",
      sectionLetter: "A",
      termCode: term.code,
    })
  );

  const bsaSection = await suite.run(
    createSection({
      actor,
      programCode: "bsa",
      sectionLetter: "A",
      termCode: term.code,
    })
  );

  const advisers = await suite.run(listAdvisers({ actor }));

  const adviser = mustFind(
    advisers.find((row) => row.id === String(adviserUser.id)),
    "adviser option"
  );

  const bsceSectionCourseRow = await suite.run(
    createSectionCourse({
      actor,
      adviserId: adviser.id,
      courseCode: "OJT",
      sectionId: bsceSection.id,
    })
  );

  const bsaSectionCourseRow = await suite.run(
    createSectionCourse({
      actor,
      adviserId: adviser.id,
      courseCode: "OJT",
      sectionId: bsaSection.id,
    })
  );

  const options = await suite.run(listStudentOptions({ actor }));

  const bsceProgram = mustFind(
    options.programs.find((row) => row.code === "BSCE"),
    "BSCE program option"
  );

  const bsaProgram = mustFind(
    options.programs.find((row) => row.code === "BSA"),
    "BSA program option"
  );

  const bsceSectionCourse = mustFind(
    options.sectionCourses.find((row) => row.sectionCode === bsceSection.code),
    "BSCE section course option"
  );

  const bsaSectionCourse = mustFind(
    options.sectionCourses.find((row) => row.sectionCode === bsaSection.code),
    "BSA section course option"
  );

  return {
    actor,
    bsaProgram,
    bsaSection,
    bsaSectionCourse,
    bsaSectionCourseRow,
    bsceProgram,
    bsceSection,
    bsceSectionCourse,
    bsceSectionCourseRow,
    term,
  };
};

const baseStudent = {
  email: "juan.reyes@test.local",
  extensionName: "",
  firstName: "Juan",
  middleName: "",
  studentId: "20270001",
  surname: "Reyes",
};

const failureOf = async <A, E>(
  run: (
    effect: Effect.Effect<E | null, never, AppServices>
  ) => Promise<E | null>,
  effect: Effect.Effect<A, E, AppServices>
) =>
  await run(
    effect.pipe(
      Effect.match({ onFailure: (error) => error, onSuccess: () => null })
    )
  );

describe("students through the students facade", () => {
  afterAll(async () => {
    await closeTestDatabase();
  });

  it("creates a Year 3 BSCE student and reads it back by id and by list", async () => {
    await withTestDatabase(async (suite) => {
      const setup = await setupPrerequisites(suite);

      expect({
        bsaYear: setup.bsaProgram.ojtStartYear,
        bsceSectionCode: setup.bsceSection.code,
        bsceSectionYear: setup.bsceSectionCourse.yearLevel,
        bsceYear: setup.bsceProgram.ojtStartYear,
      }).toStrictEqual({
        bsaYear: 4,
        bsceSectionCode: "BSCE3A",
        bsceSectionYear: 3,
        bsceYear: 3,
      });

      const created = await suite.run(
        saveStudent({
          actor: setup.actor,
          ...baseStudent,
          id: null,
          programId: setup.bsceProgram.id,
          sectionCourseId: setup.bsceSectionCourse.id,
          yearLevel: 3,
        })
      );

      const detail = await suite.run(
        getStudent({ actor: setup.actor, id: created.id })
      );

      expect({
        email: detail.email,
        extensionName: detail.extensionName,
        firstName: detail.firstName,
        id: detail.id,
        middleName: detail.middleName,
        name: detail.name,
        programCode: detail.programCode,
        programId: detail.programId,
        sectionCode: detail.sectionCode,
        sectionCourseId: detail.sectionCourseId,
        studentId: detail.studentId,
        surname: detail.surname,
        yearLevel: detail.yearLevel,
      }).toStrictEqual({
        email: "juan.reyes@test.local",
        extensionName: "",
        firstName: "Juan",
        id: created.id,
        middleName: "",
        name: "Juan Reyes",
        programCode: "BSCE",
        programId: setup.bsceProgram.id,
        sectionCode: "BSCE3A",
        sectionCourseId: setup.bsceSectionCourse.id,
        studentId: "20270001",
        surname: "Reyes",
        yearLevel: 3,
      });

      const rows = await suite.run(listStudents({ actor: setup.actor }));

      expect(
        rows.map((row) => ({
          id: row.id,
          programCode: row.programCode,
          sectionCourseId: row.sectionCourseId,
          studentId: row.studentId,
          yearLevel: row.yearLevel,
        }))
      ).toStrictEqual([
        {
          id: created.id,
          programCode: "BSCE",
          sectionCourseId: setup.bsceSectionCourse.id,
          studentId: "20270001",
          yearLevel: 3,
        },
      ]);
    });
  });

  it("updates surname and email by id and keeps the student id", async () => {
    await withTestDatabase(async (suite) => {
      const setup = await setupPrerequisites(suite);

      const created = await suite.run(
        saveStudent({
          actor: setup.actor,
          ...baseStudent,
          id: null,
          programId: setup.bsceProgram.id,
          sectionCourseId: setup.bsceSectionCourse.id,
          yearLevel: 3,
        })
      );

      const updated = await suite.run(
        saveStudent({
          actor: setup.actor,
          email: "juan.santos@test.local",
          extensionName: "",
          firstName: "Juan",
          id: created.id,
          middleName: "",
          programId: setup.bsceProgram.id,
          sectionCourseId: setup.bsceSectionCourse.id,
          studentId: "20270001",
          surname: "Santos",
          yearLevel: 3,
        })
      );

      expect(updated.id).toBe(created.id);

      const detail = await suite.run(
        getStudent({ actor: setup.actor, id: created.id })
      );

      expect({
        email: detail.email,
        firstName: detail.firstName,
        name: detail.name,
        studentId: detail.studentId,
        surname: detail.surname,
      }).toStrictEqual({
        email: "juan.santos@test.local",
        firstName: "Juan",
        name: "Juan Santos",
        studentId: "20270001",
        surname: "Santos",
      });
    });
  });

  it("rejects Year 3 for a program whose OJT year is 4", async () => {
    await withTestDatabase(async (suite) => {
      const setup = await setupPrerequisites(suite);

      const outcome = await suite.run(
        outcomeOf(
          saveStudent({
            actor: setup.actor,
            ...baseStudent,
            id: null,
            programId: setup.bsaProgram.id,
            sectionCourseId: setup.bsaSectionCourse.id,
            yearLevel: 3,
          })
        )
      );

      expect(outcome).toStrictEqual({
        code: "VALIDATION",
        message: "The year level must match the program OJT year.",
      });

      const rows = await suite.run(listStudents({ actor: setup.actor }));

      expect(rows).toHaveLength(0);
    });
  });

  it("rejects a section course from another program", async () => {
    await withTestDatabase(async (suite) => {
      const setup = await setupPrerequisites(suite);

      const outcome = await suite.run(
        outcomeOf(
          saveStudent({
            actor: setup.actor,
            ...baseStudent,
            id: null,
            programId: setup.bsceProgram.id,
            sectionCourseId: setup.bsaSectionCourse.id,
            yearLevel: 3,
          })
        )
      );

      expect(outcome).toStrictEqual({
        code: "VALIDATION",
        message: "The section course must belong to the program.",
      });

      const rows = await suite.run(listStudents({ actor: setup.actor }));

      expect(rows).toHaveLength(0);
    });
  });

  it("rejects a section course whose year differs from the student year", async () => {
    await withTestDatabase(async (suite) => {
      const setup = await setupPrerequisites(suite);

      const programRow = await suite.db.program.findFirstOrThrow({
        where: { slug: setup.bsceProgram.id },
      });

      const termRow = await suite.db.academicTerm.findFirstOrThrow({
        where: { slug: setup.bsceSectionCourse.termId },
      });

      const mismatched = await suite.db.section.create({
        data: {
          generatedName: "BSCE4Z",
          programId: programRow.id,
          sectionIdentifier: "Z",
          slug: "bsce4z-test-section",
          termId: termRow.id,
          yearLevel: 4,
        },
      });

      const options = await suite.run(
        listStudentOptions({ actor: setup.actor })
      );

      const mismatchedOption = mustFind(
        options.sectionCourses.find((row) => row.id === mismatched.slug),
        "mismatched section course option"
      );

      expect({
        programId: mismatchedOption.programId,
        yearLevel: mismatchedOption.yearLevel,
      }).toStrictEqual({
        programId: setup.bsceProgram.id,
        yearLevel: 4,
      });

      const outcome = await suite.run(
        outcomeOf(
          saveStudent({
            actor: setup.actor,
            ...baseStudent,
            id: null,
            programId: setup.bsceProgram.id,
            sectionCourseId: mismatchedOption.id,
            yearLevel: 3,
          })
        )
      );

      expect(outcome).toStrictEqual({
        code: "VALIDATION",
        message: "The section year must match the student year.",
      });

      const rows = await suite.run(listStudents({ actor: setup.actor }));

      expect(rows).toHaveLength(0);
    });
  });

  it("rejects year level 2", async () => {
    await withTestDatabase(async (suite) => {
      const setup = await setupPrerequisites(suite);

      const outcome = await suite.run(
        outcomeOf(
          saveStudent({
            actor: setup.actor,
            ...baseStudent,
            id: null,
            programId: setup.bsceProgram.id,
            sectionCourseId: setup.bsceSectionCourse.id,
            yearLevel: 2,
          })
        )
      );

      expect(outcome).toStrictEqual({
        code: "VALIDATION",
        message: "Select the year level.",
      });

      const rows = await suite.run(listStudents({ actor: setup.actor }));

      expect(rows).toHaveLength(0);
    });
  });

  it("rejects a second create with a duplicate student id", async () => {
    await withTestDatabase(async (suite) => {
      const setup = await setupPrerequisites(suite);

      await suite.run(
        saveStudent({
          actor: setup.actor,
          ...baseStudent,
          id: null,
          programId: setup.bsceProgram.id,
          sectionCourseId: setup.bsceSectionCourse.id,
          yearLevel: 3,
        })
      );

      const outcome = await suite.run(
        outcomeOf(
          saveStudent({
            actor: setup.actor,
            email: "juan.other@test.local",
            extensionName: "",
            firstName: "Juan",
            id: null,
            middleName: "",
            programId: setup.bsceProgram.id,
            sectionCourseId: setup.bsceSectionCourse.id,
            studentId: "20270001",
            surname: "Other",
            yearLevel: 3,
          })
        )
      );

      expect(outcome).toStrictEqual({
        code: "CONFLICT",
        message: "This student ID already exists.",
      });

      const rows = await suite.run(listStudents({ actor: setup.actor }));

      expect(rows).toHaveLength(1);
    });
  });

  it("previews and imports one valid BSCE Year 3 row", async () => {
    await withTestDatabase(async (suite) => {
      const setup = await setupPrerequisites(suite);

      const csv = [
        csvColumns.join(","),
        "20270002,Ana,,Garcia,,3,BSCE,BSCE3A OJT,ana.garcia@test.local",
      ].join("\n");

      const preview = await suite.run(
        previewStudentImport({
          actor: setup.actor,
          content: csv,
          format: "csv",
          termCode: setup.term.code,
        })
      );

      expect({
        failed: preview.failed,
        rows: preview.rows,
        valid: preview.valid,
      }).toStrictEqual({
        failed: 0,
        rows: [
          {
            classification: "new",
            errors: [],
            line: 2,
            status: "created",
            studentId: "20270002",
          },
        ],
        valid: 1,
      });

      const imported = await suite.run(
        importStudents({
          actor: setup.actor,
          content: csv,
          format: "csv",
          previewDigest: preview.digest,
          termCode: setup.term.code,
        })
      );

      expect({
        committed: imported.committed,
        created: imported.created,
        failed: imported.failed,
        rows: imported.rows,
        skipped: imported.skipped,
        updated: imported.updated,
      }).toStrictEqual({
        committed: true,
        created: 1,
        failed: 0,
        rows: [
          {
            classification: "new",
            errors: [],
            line: 2,
            status: "created",
            studentId: "20270002",
          },
        ],
        skipped: 0,
        updated: 0,
      });

      const rows = await suite.run(listStudents({ actor: setup.actor }));

      const row = mustFind(
        rows.find((item) => item.studentId === "20270002"),
        "imported student row"
      );

      const detail = await suite.run(
        getStudent({ actor: setup.actor, id: row.id })
      );

      expect({
        email: detail.email,
        firstName: detail.firstName,
        name: detail.name,
        programId: detail.programId,
        sectionCourseId: detail.sectionCourseId,
        studentId: detail.studentId,
        surname: detail.surname,
        yearLevel: detail.yearLevel,
      }).toStrictEqual({
        email: "ana.garcia@test.local",
        firstName: "Ana",
        name: "Ana Garcia",
        programId: setup.bsceProgram.id,
        sectionCourseId: setup.bsceSectionCourse.id,
        studentId: "20270002",
        surname: "Garcia",
        yearLevel: 3,
      });
    });
  });

  it("creates a student account without the mailer and skips a repeat", async () => {
    await withTestDatabase(async (suite) => {
      const setup = await setupPrerequisites(suite);

      const created = await suite.run(
        saveStudent({
          actor: setup.actor,
          ...baseStudent,
          id: null,
          programId: setup.bsceProgram.id,
          sectionCourseId: setup.bsceSectionCourse.id,
          yearLevel: 3,
        })
      );

      const releaseAt = new Date(Date.now() + 86_400_000);

      const batch = await suite.run(
        createStudentAccounts({
          releaseAt,
          actor: setup.actor,
          profileIds: [created.id],
        })
      );

      expect({
        created: batch.created.map((row) => ({
          email: row.email,
          name: row.name,
          profileId: row.profileId,
          studentId: row.studentId,
        })),
        skipped: batch.skipped,
      }).toStrictEqual({
        created: [
          {
            email: "juan.reyes@test.local",
            name: "Juan Reyes",
            profileId: created.id,
            studentId: "20270001",
          },
        ],
        skipped: [],
      });
      expect(batch.created[0]).not.toHaveProperty("password");

      const detail = await suite.run(
        getStudent({ actor: setup.actor, id: created.id })
      );

      let token = "";

      const deliver = (now: Date) =>
        dispatchInvitation({
          now,
          secret: "student-integration",
          send: (message) =>
            Effect.sync(() => {
              ({ token } = message);

              return "accepted" as const;
            }),
        });

      const before = await suite.run(deliver(new Date()));
      const after = await suite.run(deliver(releaseAt));
      expect([detail.accountState, before, after]).toStrictEqual([
        "none",
        "idle",
        "accepted",
      ]);

      const activated = await suite.run(
        activateInvitation({ token, password: "Student-test-123!" })
      );

      const active = await suite.run(
        getStudent({ actor: setup.actor, id: created.id })
      );

      expect([activated, active.accountState]).toStrictEqual([true, "active"]);

      const repeat = await suite.run(
        createStudentAccounts({
          actor: setup.actor,
          profileIds: [created.id],
        })
      );

      expect(repeat).toStrictEqual({
        created: [],
        skipped: [
          {
            profileId: created.id,
            reason: "The account already exists.",
            studentId: "20270001",
          },
        ],
      });
    });
  });

  it("rejects an email owned by a non-student user", async () => {
    await withTestDatabase(async (suite) => {
      const setup = await setupPrerequisites(suite);

      const outcome = await suite.run(
        outcomeOf(
          saveStudent({
            actor: setup.actor,
            ...baseStudent,
            email: "ada-adviser@test.local",
            id: null,
            programId: setup.bsceProgram.id,
            sectionCourseId: setup.bsceSectionCourse.id,
            yearLevel: 3,
          })
        )
      );

      expect(outcome).toStrictEqual({
        code: "CONFLICT",
        message: "This email is already in use.",
      });

      const rows = await suite.run(listStudents({ actor: setup.actor }));

      expect(rows).toHaveLength(0);
    });
  });

  it("rejects the entire batch when an email appears twice in one import file", async () => {
    await withTestDatabase(async (suite) => {
      const setup = await setupPrerequisites(suite);

      const csv = [
        csvColumns.join(","),
        "20270003,Ana,,Garcia,,3,BSCE,BSCE3A OJT,ana.garcia@test.local",
        "20270004,Ana,,Garcia,,3,BSCE,BSCE3A OJT,ana.garcia@test.local",
      ].join("\n");

      const preview = await suite.run(
        previewStudentImport({
          actor: setup.actor,
          content: csv,
          format: "csv",
          termCode: setup.term.code,
        })
      );

      expect({
        failed: preview.failed,
        rows: preview.rows,
        valid: preview.valid,
      }).toStrictEqual({
        failed: 1,
        rows: [
          {
            classification: "new",
            errors: [],
            line: 2,
            status: "created",
            studentId: "20270003",
          },
          {
            classification: "duplicate",
            errors: ["This email appears twice in the file."],
            line: 3,
            status: "skipped",
            studentId: "20270004",
          },
        ],
        valid: 1,
      });

      const imported = await suite.run(
        importStudents({
          actor: setup.actor,
          content: csv,
          format: "csv",
          previewDigest: preview.digest,
          termCode: setup.term.code,
        })
      );

      expect({
        committed: imported.committed,
        gateReason: imported.gateReason,
      }).toStrictEqual({
        committed: false,
        gateReason:
          "Correct every invalid or duplicate row before saving this batch.",
      });

      const rows = await suite.run(listStudents({ actor: setup.actor }));
      expect(rows).toHaveLength(0);
      await expect(suite.db.job.count()).resolves.toBe(0);
      await expect(suite.db.enrollment.count()).resolves.toBe(0);
    });
  });

  it("returns typed student validation and duplicate-id errors", async () => {
    await withTestDatabase(async (suite) => {
      const setup = await setupPrerequisites(suite);

      const invalid = await failureOf(
        suite.run,
        saveStudent({
          actor: setup.actor,
          ...baseStudent,
          email: "not-an-email",
          id: null,
          programId: setup.bsceProgram.id,
          sectionCourseId: setup.bsceSectionCourse.id,
          yearLevel: 3,
        })
      );

      await suite.run(
        saveStudent({
          actor: setup.actor,
          ...baseStudent,
          id: null,
          programId: setup.bsceProgram.id,
          sectionCourseId: setup.bsceSectionCourse.id,
          yearLevel: 3,
        })
      );

      const duplicate = await failureOf(
        suite.run,
        saveStudent({
          actor: setup.actor,
          ...baseStudent,
          email: "juan.other@test.local",
          id: null,
          programId: setup.bsceProgram.id,
          sectionCourseId: setup.bsceSectionCourse.id,
          yearLevel: 3,
        })
      );

      expect({
        duplicate:
          duplicate instanceof StudentConflictError
            ? { reason: duplicate.reason, transient: duplicate.transient }
            : null,
        invalid:
          invalid instanceof StudentValidationError
            ? { reason: invalid.reason, transient: invalid.transient }
            : null,
      }).toStrictEqual({
        duplicate: {
          reason: "this_student_id_already_exists",
          transient: false,
        },
        invalid: { reason: "enter_a_valid_email", transient: false },
      });
    });
  });
});
