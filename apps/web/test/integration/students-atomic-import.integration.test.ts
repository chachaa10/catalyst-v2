import {
  createSection,
  createSectionCourse,
  createTerm,
  listAdvisers,
} from "@catalyst-v2/core/academics";
import { dispatchInvitation } from "@catalyst-v2/core/identity";
import {
  buildStudentImportXlsx,
  csvColumns,
  importStudents,
  listStudentOptions,
  parseStudentImport,
  previewStudentImport,
  saveStudent,
  studentImportTemplate,
} from "@catalyst-v2/core/students";
import { Effect } from "effect";
import { afterAll, describe, expect, it } from "vite-plus/test";

import {
  closeTestDatabase,
  failureSummary,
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

const header = csvColumns.join(",");

const row = (input: {
  email: string;
  firstName: string;
  program?: string;
  section?: string;
  studentId: string;
  surname: string;
  yearLevel?: number;
}) =>
  [
    input.studentId,
    input.firstName,
    "",
    input.surname,
    "",
    String(input.yearLevel ?? 4),
    input.program ?? "BSIS",
    input.section ?? "BSIS4A OJT",
    input.email,
  ].join(",");

const setup = async (suite: TestSuite) => {
  const { actor, institutionId } = await seedAdmin(suite.db);

  const adviser = await suite.db.orm.public.User.create({
    email: "ada-import-adviser@test.local",
    givenName: "Ada",
    institutionId: BigInt(institutionId),
    name: "Ada Import Adviser",
    role: "adviser",
    slug: "test-import-adviser",
    status: "active",
    surname: "Adviser",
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

  const section = await suite.run(
    createSection({
      actor,
      programCode: "bsis",
      sectionLetter: "A",
      termCode: term.code,
    })
  );

  const advisers = await suite.run(listAdvisers({ actor }));

  const adviserOption = mustFind(
    advisers.find((entry) => entry.id === String(adviser.id)),
    "adviser option"
  );

  await suite.run(
    createSectionCourse({
      actor,
      adviserId: adviserOption.id,
      courseCode: "OJT",
      sectionId: section.id,
    })
  );

  return {
    actor,
    adviser,
    institutionId,
    options: await suite.run(listStudentOptions({ actor })),
    section,
    term,
  };
};

const createTermSection = async (
  suite: TestSuite,
  input: {
    actor: Awaited<ReturnType<typeof setup>>["actor"];
    adviserId: string;
    letter: string;
    termCode: string;
  }
) => {
  const section = await suite.run(
    createSection({
      actor: input.actor,
      programCode: "bsis",
      sectionLetter: input.letter,
      termCode: input.termCode,
    })
  );

  return await suite.run(
    createSectionCourse({
      actor: input.actor,
      adviserId: input.adviserId,
      courseCode: "OJT",
      sectionId: section.id,
    })
  );
};

const totals = async (suite: TestSuite) => {
  const [users, sections, enrollments, jobs, audits] = await Promise.all([
    suite.db.orm.public.User.where({ role: "student" })
      .aggregate((a) => ({ total: a.count() }))
      .then((r) => r.total),
    suite.db.orm.public.Section.aggregate((a) => ({ total: a.count() })).then(
      (r) => r.total
    ),
    suite.db.orm.public.Enrollment.aggregate((a) => ({
      total: a.count(),
    })).then((r) => r.total),
    suite.db.orm.public.Job.aggregate((a) => ({ total: a.count() })).then(
      (r) => r.total
    ),
    suite.db.orm.public.AuditLog.aggregate((a) => ({ total: a.count() })).then(
      (r) => r.total
    ),
  ]);

  return { audits, enrollments, jobs, sections, users };
};

describe("3.2 atomic enrollment imports", () => {
  afterAll(async () => {
    await closeTestDatabase();
  });

  it("provides downloadable CSV and XLSX sample templates and parses both formats", async () => {
    await withTestDatabase(async (suite) => {
      await setup(suite);

      const csvTemplate = studentImportTemplate("csv");
      const xlsxTemplate = studentImportTemplate("xlsx");

      const csvParsed = parseStudentImport({
        content: csvTemplate.bytes,
        format: "csv",
      });

      const xlsxParsed = parseStudentImport({
        content: xlsxTemplate.bytes,
        format: "xlsx",
      });

      const badHeader = parseStudentImport({
        content: "studentId,surname\n20270001,Reyes",
        format: "csv",
      });

      expect({
        contentType: csvTemplate.contentType,
        filename: csvTemplate.filename,
        header: new TextDecoder()
          .decode(csvTemplate.bytes)
          .includes(csvColumns.join(",")),
        xlsxContentType: xlsxTemplate.contentType,
        xlsxFilename: xlsxTemplate.filename,
        badHeader,
        csvRows: csvParsed.ok ? csvParsed.records : null,
        sameRows:
          csvParsed.ok && xlsxParsed.ok
            ? xlsxParsed.records.map((entry) => entry.cells)
            : null,
      }).toStrictEqual({
        badHeader: {
          ok: false,
          reason: "the_header_does_not_match_the_template",
        },
        contentType: "text/csv; charset=utf-8",
        csvRows: [
          {
            cells: [
              "20260001",
              "Maria",
              "",
              "Santos",
              "",
              "4",
              "BSIS",
              "BSIS4A OJT",
              "maria.santos@example.com",
            ],
            line: 2,
          },
          {
            cells: [
              "20260002",
              "Jose",
              "",
              "Cruz",
              "",
              "4",
              "BSIS",
              "BSIS4A OJT",
              "jose.cruz@example.com",
            ],
            line: 3,
          },
        ],
        filename: "student-import-template.csv",
        header: true,
        sameRows: [
          [
            "20260001",
            "Maria",
            "",
            "Santos",
            "",
            "4",
            "BSIS",
            "BSIS4A OJT",
            "maria.santos@example.com",
          ],
          [
            "20260002",
            "Jose",
            "",
            "Cruz",
            "",
            "4",
            "BSIS",
            "BSIS4A OJT",
            "jose.cruz@example.com",
          ],
        ],
        xlsxContentType:
          "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
        xlsxFilename: "student-import-template.xlsx",
      });
    });
  });

  it("rejects the entire CSV batch when one row is invalid and writes nothing", async () => {
    await withTestDatabase(async (suite) => {
      const { actor, term } = await setup(suite);

      const csv = [
        header,
        row({
          email: "ana.garcia@test.local",
          firstName: "Ana",
          studentId: "20270002",
          surname: "Garcia",
        }),
        row({
          email: "not-an-email",
          firstName: "Badr",
          studentId: "BADID1",
          surname: "Santos",
        }),
      ].join("\n");

      const preview = await suite.run(
        previewStudentImport({
          actor,
          content: csv,
          format: "csv",
          termCode: term.code,
        })
      );

      const before = await totals(suite);

      const outcome = await suite.run(
        importStudents({
          actor,
          confirmSections: true,
          content: csv,
          format: "csv",
          previewDigest: preview.digest,
          termCode: term.code,
        })
      );

      expect({
        committed: outcome.committed,
        errors: outcome.rows[1]?.errors,
        totals: await totals(suite),
        classifications: outcome.rows.map((entry) => entry.classification),
      }).toStrictEqual({
        classifications: ["new", "invalid"],
        committed: false,
        errors: ["Enter 8 digits for the student ID.", "Enter a valid email."],
        totals: before,
      });
    });
  });

  it("rejects the entire XLSX batch when one row is invalid and writes nothing", async () => {
    await withTestDatabase(async (suite) => {
      const { actor, term } = await setup(suite);

      const xlsx = buildStudentImportXlsx([
        [...csvColumns],
        [
          "20270003",
          "Ana",
          "",
          "Garcia",
          "",
          "4",
          "BSIS",
          "BSIS4A OJT",
          "ana.xlsx@test.local",
        ],
        [
          "BADID1",
          "Badr",
          "",
          "Santos",
          "",
          "4",
          "BSIS",
          "BSIS4A OJT",
          "badr.xlsx@test.local",
        ],
      ]);

      const preview = await suite.run(
        previewStudentImport({
          actor,
          content: xlsx,
          format: "xlsx",
          termCode: term.code,
        })
      );

      const before = await totals(suite);

      const outcome = await suite.run(
        importStudents({
          actor,
          confirmSections: true,
          content: xlsx,
          format: "xlsx",
          previewDigest: preview.digest,
          termCode: term.code,
        })
      );

      expect({
        committed: outcome.committed,
        classifications: outcome.rows.map((entry) => entry.classification),
        totals: await totals(suite),
      }).toStrictEqual({
        classifications: ["new", "invalid"],
        committed: false,
        totals: before,
      });
    });
  });

  it("previews new, returning, invalid, duplicate and missing-section rows with humanized reasons", async () => {
    await withTestDatabase(async (suite) => {
      const { actor, adviser, term } = await setup(suite);

      const seedCsv = [
        header,
        row({
          email: "returning.garcia@test.local",
          firstName: "Ana",
          studentId: "20270010",
          surname: "Garcia",
        }),
      ].join("\n");

      const seedPreview = await suite.run(
        previewStudentImport({
          actor,
          content: seedCsv,
          format: "csv",
          termCode: term.code,
        })
      );

      await suite.run(
        importStudents({
          actor,
          confirmSections: true,
          content: seedCsv,
          format: "csv",
          previewDigest: seedPreview.digest,
          termCode: term.code,
        })
      );

      const secondTerm = await suite.run(
        createTerm({
          actor,
          endsAt: "2028-05-18",
          semester: "second",
          startsAt: "2028-01-10",
          state: "planned",
        })
      );

      await createTermSection(suite, {
        actor,
        adviserId: String(adviser.id),
        letter: "A",
        termCode: secondTerm.code,
      });

      const csv = [
        header,
        row({
          email: "new.cruz@test.local",
          firstName: "Jose",
          section: "BSIS4B OJT",
          studentId: "20270011",
          surname: "Cruz",
        }),
        row({
          email: "returning.garcia@test.local",
          firstName: "Ana",
          studentId: "20270010",
          surname: "Garcia",
        }),
        row({
          email: "blank.section@test.local",
          firstName: "Luz",
          section: "",
          studentId: "20270012",
          surname: "Reyes",
        }),
        row({
          email: "duplicate.id@test.local",
          firstName: "Jose",
          section: "BSIS4B OJT",
          studentId: "20270011",
          surname: "Cruz",
        }),
      ].join("\n");

      const preview = await suite.run(
        previewStudentImport({
          actor,
          content: csv,
          format: "csv",
          termCode: secondTerm.code,
        })
      );

      expect({
        classifications: preview.classifications,
        newSections: preview.newSections,
        requiresSectionConfirmation: preview.requiresSectionConfirmation,
        reasons: preview.rows.map((entry) => entry.errors[0]),
      }).toStrictEqual({
        classifications: {
          duplicate: 1,
          invalid: 1,
          missing_section: 1,
          new: 0,
          returning: 1,
        },
        newSections: ["BSIS4B"],
        requiresSectionConfirmation: true,
        reasons: [
          "Section BSIS4B will be created.",
          undefined,
          "Enter the section.",
          "This student ID appears twice in the file.",
        ],
      });
    });
  });

  it("enforces the confirmed-content gate and commits sections, accounts, enrollments and activation jobs together", async () => {
    await withTestDatabase(async (suite) => {
      const { actor, term } = await setup(suite);

      const csv = [
        header,
        row({
          email: "maria.santos@test.local",
          firstName: "Maria",
          section: "BSIS4B OJT",
          studentId: "20270020",
          surname: "Santos",
        }),
      ].join("\n");

      const preview = await suite.run(
        previewStudentImport({
          actor,
          content: csv,
          format: "csv",
          termCode: term.code,
        })
      );

      const before = await totals(suite);

      const wrongContent = await suite.run(
        importStudents({
          actor,
          confirmSections: true,
          content: `${csv}\n${row({
            email: "other@test.local",
            firstName: "Other",
            studentId: "20270021",
            surname: "Person",
          })}`,
          format: "csv",
          previewDigest: preview.digest,
          termCode: term.code,
        })
      );

      const unconfirmed = await suite.run(
        importStudents({
          actor,
          content: csv,
          format: "csv",
          previewDigest: preview.digest,
          termCode: term.code,
        })
      );

      const rejectedTotals = await totals(suite);

      const committed = await suite.run(
        importStudents({
          actor,
          confirmSections: true,
          content: csv,
          format: "csv",
          previewDigest: preview.digest,
          termCode: term.code,
        })
      );

      const createdSection = await suite.db.orm.public.Section.where({
        generatedName: "BSIS4B",
      }).firstOrThrow();

      const createdJob = await suite.db.orm.public.Job.where({
        subjectType: "activation",
      }).firstOrThrow();

      expect({
        committed: committed.committed,
        createdSectionIdentifier: createdSection.sectionIdentifier,
        jobStatus: createdJob.status,
        sectionsCreated: committed.sectionsCreated,
        activationJobs: committed.activationJobs,
      }).toStrictEqual({
        activationJobs: 1,
        committed: true,
        createdSectionIdentifier: "B",
        jobStatus: "pending",
        sectionsCreated: ["BSIS4B"],
      });
      expect({
        wrongContent: wrongContent.gateReason,
        unconfirmed: unconfirmed.gateReason,
        rejectedTotals,
      }).toStrictEqual({
        rejectedTotals: before,
        unconfirmed: "Confirm the new sections before saving this batch.",
        wrongContent:
          "The file or term changed since the preview. Preview again before saving.",
      });

      const delivery = await suite.run(
        dispatchInvitation({
          now: new Date(Date.now() + 1000),
          secret: "import-test-secret",
          send: () => Effect.succeed("failed" as const),
        })
      );

      expect(delivery).toBe("failed");
      await expect(
        suite.db.orm.public.Job.where({ id: createdJob.id }).first()
      ).resolves.toMatchObject({ status: "failed" });
      await expect(totals(suite)).resolves.toStrictEqual({
        ...before,
        audits: before.audits + 3,
        enrollments: before.enrollments + 1,
        jobs: before.jobs + 1,
        sections: before.sections + 1,
        users: before.users + 1,
      });
    });
  });

  it("preserves returning accounts, rejects identity conflicts and duplicate term enrollments, and never resends activation", async () => {
    await withTestDatabase(async (suite) => {
      const { actor, adviser, term } = await setup(suite);

      const firstCsv = [
        header,
        row({
          email: "ana.garcia@test.local",
          firstName: "Ana",
          studentId: "20270030",
          surname: "Garcia",
        }),
      ].join("\n");

      const firstPreview = await suite.run(
        previewStudentImport({
          actor,
          content: firstCsv,
          format: "csv",
          termCode: term.code,
        })
      );

      await suite.run(
        importStudents({
          actor,
          confirmSections: true,
          content: firstCsv,
          format: "csv",
          previewDigest: firstPreview.digest,
          termCode: term.code,
        })
      );

      const secondTerm = await suite.run(
        createTerm({
          actor,
          endsAt: "2028-05-18",
          semester: "second",
          startsAt: "2028-01-10",
          state: "planned",
        })
      );

      await createTermSection(suite, {
        actor,
        adviserId: String(adviser.id),
        letter: "A",
        termCode: secondTerm.code,
      });

      const returningCsv = [
        header,
        row({
          email: "ana.garcia@test.local",
          firstName: "Ana",
          studentId: "20270030",
          surname: "Garcia",
        }),
      ].join("\n");

      const returningPreview = await suite.run(
        previewStudentImport({
          actor,
          content: returningCsv,
          format: "csv",
          termCode: secondTerm.code,
        })
      );

      const before = await totals(suite);

      const returning = await suite.run(
        importStudents({
          actor,
          confirmSections: true,
          content: returningCsv,
          format: "csv",
          previewDigest: returningPreview.digest,
          termCode: secondTerm.code,
        })
      );

      const after = await totals(suite);

      const sameTermPreview = await suite.run(
        previewStudentImport({
          actor,
          content: returningCsv,
          format: "csv",
          termCode: secondTerm.code,
        })
      );

      const conflictCsv = [
        header,
        row({
          email: "ana.garcia@test.local",
          firstName: "Anna",
          studentId: "20270030",
          surname: "Garcia",
        }),
      ].join("\n");

      const conflictPreview = await suite.run(
        previewStudentImport({
          actor,
          content: conflictCsv,
          format: "csv",
          termCode: term.code,
        })
      );

      const beforeConflict = await totals(suite);

      const conflictCommit = await suite.run(
        importStudents({
          actor,
          confirmSections: true,
          content: conflictCsv,
          format: "csv",
          previewDigest: conflictPreview.digest,
          termCode: term.code,
        })
      );

      expect({
        activationJobs: returning.activationJobs,
        classifications: returningPreview.classifications,
        committed: returning.committed,
        delta: {
          enrollments: after.enrollments - before.enrollments,
          jobs: after.jobs - before.jobs,
          users: after.users - before.users,
        },
      }).toStrictEqual({
        activationJobs: 0,
        classifications: {
          duplicate: 0,
          invalid: 0,
          missing_section: 0,
          new: 0,
          returning: 1,
        },
        committed: true,
        delta: { enrollments: 1, jobs: 0, users: 0 },
      });
      expect({
        conflictCommitted: conflictCommit.committed,
        conflictReason: conflictPreview.rows[0]?.errors[0],
        duplicateReason: sameTermPreview.rows[0]?.errors[0],
        totalsUnchanged: await totals(suite),
      }).toStrictEqual({
        conflictCommitted: false,
        conflictReason:
          "The first name does not match the existing student record.",
        duplicateReason: "The student is already enrolled in this term.",
        totalsUnchanged: beforeConflict,
      });
    });
  });

  it("rejects graduation while required OJT is incomplete and records section correction history", async () => {
    await withTestDatabase(async (suite) => {
      const { actor, adviser, institutionId, options, term } =
        await setup(suite);

      await createTermSection(suite, {
        actor,
        adviserId: String(adviser.id),
        letter: "B",
        termCode: term.code,
      });
      const updatedOptions = await suite.run(listStudentOptions({ actor }));

      const program = mustFind(
        options.programs.find((entry) => entry.code === "BSIS"),
        "BSIS program"
      );

      const sectionCourseA = mustFind(
        options.sectionCourses.find((entry) => entry.sectionCode === "BSIS4A"),
        "BSIS4A section course"
      );

      const sectionCourseB = mustFind(
        updatedOptions.sectionCourses.find(
          (entry) => entry.sectionCode === "BSIS4B"
        ),
        "BSIS4B section course"
      );

      const fields = {
        actor,
        email: "grad.test@test.local",
        extensionName: "",
        firstName: "Grace",
        middleName: "",
        programId: program.id,
        studentId: "20270040",
        surname: "Santos",
        yearLevel: 4,
      };

      const created = await suite.run(
        saveStudent({
          ...fields,
          id: null,
          sectionCourseId: sectionCourseA.id,
          status: "enrolled",
        })
      );

      const premature = await suite.run(
        Effect.flip(
          saveStudent({
            ...fields,
            id: created.id,
            sectionCourseId: sectionCourseA.id,
            status: "graduated",
            graduationDate: "2026-06-30",
          })
        )
      );

      const studentRow = await suite.db.orm.public.User.where({
        slug: created.id,
      }).firstOrThrow();

      const programRow = await suite.db.orm.public.Program.where({
        slug: program.id,
      }).firstOrThrow();

      const company = await suite.db.orm.public.Company.create({
        address: "1 Campus Road",
        contactEmail: "office@test.local",
        contactPhone: "09170000000",
        industry: "Technology",
        institutionId: BigInt(institutionId),
        registeredName: "Test Partner",
        slug: "test-partner",
        source: "employer_registered",
        status: "verified",
      });

      await suite.db.orm.public.Placement.create({
        company: (rel) => rel.connect({ id: company.id }),
        carryOverMinutes: 486 * 60,
        program: (rel) => rel.connect({ id: programRow.id }),
        positionTitle: "OJT",
        requiredHoursSnapshot: 486,
        slug: "test-completed-placement",
        source: "internal",
        status: "pending_completion_review",
        student: (rel) => rel.connect({ id: studentRow.id }),
      });

      const decision = {
        ...fields,
        id: created.id,
        sectionCourseId: sectionCourseA.id,
        status: "graduated" as const,
      };

      const pending = await suite.run(
        Effect.flip(saveStudent({ ...decision, graduationDate: "2026-06-30" }))
      );

      await suite.db.orm.public.Placement.where({
        slug: "test-completed-placement",
      }).updateFirst({
        status: "completed",
        officialCompletionDate: "2026-04-01",
        completedAt: new Date("2026-04-12"),
      });

      const invalidDates = await suite.run(
        Effect.forEach(["", "2026-02-30", "2999-01-01"], (graduationDate) =>
          Effect.flip(saveStudent({ ...decision, graduationDate }))
        )
      );

      const unauthorized = {
        ...actor,
        role: "student" as const,
        userId: String(studentRow.id),
      };

      const denied = await suite.run(
        Effect.flip(
          saveStudent({
            ...decision,
            actor: unauthorized,
            graduationDate: "2026-06-30",
          })
        )
      );

      const batch = {
        actor,
        format: "csv" as const,
        termCode: term.code,
        content: [
          `${header},status,graduationDate`,
          `${row(fields)},graduated,2026-06-15`,
        ].join("\n"),
      };

      const second = `${row({
        ...fields,
        studentId: "20270041",
        email: "second@test.local",
      })},graduated,2026-06-15`;

      const mixed = { ...batch, content: `${batch.content}\n${second}` };
      const preview = await suite.run(previewStudentImport(mixed));

      const rejected = await suite.run(
        importStudents({
          ...mixed,
          previewDigest: preview.digest,
          confirmSections: true,
        })
      );

      const current = async () =>
        await suite.db.orm.public.Enrollment.where({
          studentId: studentRow.id,
        }).firstOrThrow();

      const unchanged = await current();
      expect({
        committed: rejected.committed,
        errors: rejected.rows.map((entry) => entry.errors),
        status: unchanged.status,
      }).toStrictEqual({
        committed: false,
        errors: [
          [],
          ["Complete the required OJT before marking the student graduated."],
        ],
        status: "enrolled",
      });

      const valid = await suite.run(previewStudentImport(batch));

      const deniedImport = await suite.run(
        Effect.flip(
          importStudents({
            ...batch,
            actor: unauthorized,
            previewDigest: valid.digest,
            confirmSections: true,
          })
        )
      );

      expect(
        [denied, deniedImport].map((error) => failureSummary(error).code)
      ).toStrictEqual(["FORBIDDEN", "FORBIDDEN"]);

      const committed = await suite.run(
        importStudents({
          ...batch,
          previewDigest: valid.digest,
          confirmSections: true,
        })
      );

      const imported = await current();

      const graduated = await suite.run(
        saveStudent({
          ...fields,
          id: created.id,
          sectionCourseId: sectionCourseA.id,
          status: "graduated",
          graduationDate: "2026-06-30",
        })
      );

      const enrollment = await suite.db.orm.public.Enrollment.where({
        studentId: studentRow.id,
      }).firstOrThrow();

      const corrected = await suite.run(
        saveStudent({
          ...fields,
          id: created.id,
          sectionCourseId: sectionCourseB.id,
          status: "enrolled",
        })
      );

      const audit = await suite.db.orm.public.AuditLog.where({
        action: "student.section_correction",
      }).first();

      await suite.db.orm.public.Program.where({
        id: programRow.id,
      }).updateFirst({ requiredHoursDefault: 0 });

      const exempt = await suite.run(
        saveStudent({
          ...decision,
          id: null,
          email: "exempt@test.local",
          studentId: "20270042",
          graduationDate: "2026-06-30",
        })
      );

      expect(
        invalidDates.map((error) => failureSummary(error).message)
      ).toStrictEqual(
        Array.from(
          { length: 3 },
          () =>
            "Enter a valid official graduation date in YYYY-MM-DD format, no later than today."
        )
      );
      expect(
        [premature, pending].map((error) => failureSummary(error))
      ).toStrictEqual(
        Array.from({ length: 2 }, () => ({
          code: "VALIDATION",
          message:
            "Complete the required OJT before marking the student graduated.",
        }))
      );
      expect({
        exempt: exempt.id.length > 0,
        committed: committed.committed,
        bulkStatus: imported.status,
        bulkDate: imported.graduationDate,
        individualDate: enrollment.graduationDate,
        auditAction: audit?.action,
        auditValues: audit?.newValues,
        correctionId: corrected.id,
        graduatedId: graduated.id,
      }).toStrictEqual({
        exempt: true,
        committed: true,
        bulkStatus: "graduated",
        bulkDate: "2026-06-15",
        individualDate: "2026-06-30",
        auditAction: "student.section_correction",
        auditValues: {
          outcome: "done",
          sectionFrom: "BSIS4A",
          sectionTo: "BSIS4B",
          studentId: "20270040",
        },
        correctionId: created.id,
        graduatedId: created.id,
      });
    });
  });

  it("imports a large batch with one lookup set and one audit set", async () => {
    await withTestDatabase(async (suite) => {
      const { actor, term } = await setup(suite);
      const rows = Array.from({ length: 40 }, (...[, index]) => {
        const suffix = String(index + 1).padStart(4, "0");

        return row({
          email: `batch.${suffix}@test.local`,
          firstName: `First${suffix}`,
          studentId: `2027${suffix}`,
          surname: `Last${suffix}`,
        });
      });
      const csv = [header, ...rows].join("\n");
      const preview = await suite.run(
        previewStudentImport({
          actor,
          content: csv,
          format: "csv",
          termCode: term.code,
        })
      );
      const before = await totals(suite);
      const committed = await suite.run(
        importStudents({
          actor,
          confirmSections: true,
          content: csv,
          format: "csv",
          previewDigest: preview.digest,
          termCode: term.code,
        })
      );
      const after = await totals(suite);
      const [importAudits, accountAudits] = await Promise.all([
        suite.db.orm.public.AuditLog.where({
          action: "student.import_create",
        }).all(),
        suite.db.orm.public.AuditLog.where({ action: "account.created" }).all(),
      ]);

      expect({
        activationJobs: committed.activationJobs,
        classifications: preview.classifications,
        committed: committed.committed,
        created: committed.created,
        delta: {
          audits: after.audits - before.audits,
          enrollments: after.enrollments - before.enrollments,
          jobs: after.jobs - before.jobs,
          users: after.users - before.users,
        },
        auditCounts: {
          account: accountAudits.length,
          import: importAudits.length,
        },
      }).toStrictEqual({
        activationJobs: 40,
        auditCounts: { account: 40, import: 40 },
        classifications: {
          duplicate: 0,
          invalid: 0,
          missing_section: 0,
          new: 40,
          returning: 0,
        },
        committed: true,
        created: 40,
        delta: {
          audits: 80,
          enrollments: 40,
          jobs: 40,
          users: 40,
        },
      });
    });
  });
});
