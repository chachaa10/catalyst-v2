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
import type { Actor } from "@catalyst-v2/core/identity";
import type { AppServices } from "@catalyst-v2/core/layers";
import { studentNoticeTemplates } from "@catalyst-v2/core/notifications";
import { verifyCorrectionEmail } from "@catalyst-v2/core/requests";
import {
  ProfileValidationError,
  StudentConflictError,
  StudentValidationError,
  createStudentAccounts,
  csvColumns,
  getStudent,
  importStudents,
  listStudentOptions,
  listStudents,
  listStudentsPage,
  previewStudentImport,
  saveStudent,
} from "@catalyst-v2/core/students";
import { Effect, Option, Schema } from "effect";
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

  const adviserUser = await suite.db.orm.public.User.create({
    email: "ada-adviser@test.local",
    givenName: "Ada",
    institutionId: BigInt(institutionId),
    name: "Ada Adviser",
    role: "adviser",
    slug: "test-adviser",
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
    adviserUser,
    bsaProgram,
    bsaSection,
    bsaSectionCourse,
    bsaSectionCourseRow,
    bsceProgram,
    bsceSection,
    bsceSectionCourse,
    bsceSectionCourseRow,
    institutionId,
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

  it("keeps an Adviser's student list limited to the assigned term and program", async () => {
    await withTestDatabase(async (suite) => {
      const setup = await setupPrerequisites(suite);

      const termStudent = await suite.run(
        saveStudent({
          actor: setup.actor,
          ...baseStudent,
          email: "term-one@test.local",
          id: null,
          programId: setup.bsceProgram.id,
          sectionCourseId: setup.bsceSectionCourse.id,
          studentId: "20271001",
          yearLevel: 3,
        })
      );

      const secondTerm = await suite.run(
        createTerm({
          actor: setup.actor,
          endsAt: "2028-12-18",
          semester: "first",
          startsAt: "2028-08-16",
          state: "planned",
        })
      );

      const secondSection = await suite.run(
        createSection({
          actor: setup.actor,
          programCode: "bsce",
          sectionLetter: "A",
          termCode: secondTerm.code,
        })
      );

      const programRow = await suite.db.orm.public.Program.where((x) =>
        x.slug.eq(setup.bsceProgram.id)
      ).firstOrThrow();

      const sectionRow = await suite.db.orm.public.Section.where((x) =>
        x.slug.eq(secondSection.id)
      ).firstOrThrow();

      const termRow = await suite.db.orm.public.AcademicTerm.where((x) =>
        x.slug.eq(secondTerm.id)
      ).firstOrThrow();

      const otherTermStudent = await suite.db.orm.public.User.create({
        email: "term-two@test.local",
        givenName: "Other",
        institutionId: BigInt(setup.institutionId),
        name: "Other Term Student",
        role: "student",
        slug: "other-term-student",
        status: "active",
        surname: "Student",
      });

      await suite.db.orm.public.StudentProfile.create({
        studentId: "20281001",
        userId: otherTermStudent.id,
      });
      await suite.db.orm.public.Enrollment.create({
        programId: programRow.id,
        sectionId: sectionRow.id,
        slug: "other-term-enrollment",
        studentId: otherTermStudent.id,
        termId: termRow.id,
        yearLevel: 3,
      });

      const adviserActor: Actor = {
        assignmentId: setup.adviserUser.slug,
        role: "adviser",
        scopeId: setup.institutionId,
        scopeType: "institution",
        userId: String(setup.adviserUser.id),
      };

      const rows = await suite.run(listStudents({ actor: adviserActor }));

      expect(rows.map((row) => row.id)).toStrictEqual([termStudent.id]);
    });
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
          correctionReason: "School record corrected the student surname",
          correctionSource: "Official registrar enrollment record",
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

  it("rejects a protected correction without source or reason and writes nothing", async () => {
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

      const missing = await failureOf(
        suite.run,
        saveStudent({
          actor: setup.actor,
          ...baseStudent,
          id: created.id,
          programId: setup.bsceProgram.id,
          sectionCourseId: setup.bsceSectionCourse.id,
          surname: "Changed",
          yearLevel: 3,
        })
      );

      const tooLong = await failureOf(
        suite.run,
        saveStudent({
          actor: setup.actor,
          ...baseStudent,
          correctionReason: "r".repeat(1001),
          correctionSource: "s".repeat(201),
          id: created.id,
          programId: setup.bsceProgram.id,
          sectionCourseId: setup.bsceSectionCourse.id,
          surname: "Changed",
          yearLevel: 3,
        })
      );

      const detail = await suite.run(
        getStudent({ actor: setup.actor, id: created.id })
      );

      const auditRowsRows = await suite.db.orm.public.AuditLog.where((x) =>
        x.action.eq("student.identity_correction")
      ).aggregate((a) => ({ total: a.count() }));

      const notificationsRows =
        await suite.db.orm.public.Notification.aggregate((a) => ({
          total: a.count(),
        }));

      expect({
        auditRows: auditRowsRows.total,
        detailSurname: detail.surname,
        missing:
          missing instanceof ProfileValidationError
            ? missing.fieldErrors
            : null,
        notifications: notificationsRows.total,
        tooLong:
          tooLong instanceof ProfileValidationError
            ? tooLong.fieldErrors
            : null,
      }).toStrictEqual({
        auditRows: 0,
        detailSurname: "Reyes",
        missing: {
          reason: "enter_the_reason",
          source: "enter_the_source",
        },
        notifications: 0,
        tooLong: {
          reason: "keep_reason_to_1000_characters_or_fewer",
          source: "keep_source_to_200_characters_or_fewer",
        },
      });
    });
  });

  it("applies a protected correction with source and reason, audits old and new values, and notifies the student", async () => {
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

      const source = "Official registrar enrollment record 2026";
      const reason = "Corrected school entry values from the official record";

      await suite.run(
        saveStudent({
          actor: setup.actor,
          correctionReason: reason,
          correctionSource: source,
          email: baseStudent.email,
          extensionName: "Jr.",
          firstName: "Juana",
          id: created.id,
          middleName: "Santos",
          programId: setup.bsceProgram.id,
          sectionCourseId: setup.bsceSectionCourse.id,
          studentId: "20270009",
          surname: "Reyes-Santos",
          yearLevel: 3,
        })
      );

      const detail = await suite.run(
        getStudent({ actor: setup.actor, id: created.id })
      );

      const audit = await suite.db.orm.public.AuditLog.where((x) =>
        x.action.eq("student.identity_correction")
      ).firstOrThrow();

      const student = await suite.db.orm.public.User.where((x) =>
        x.slug.eq(created.id)
      ).firstOrThrow();

      const notices = await suite.db.orm.public.Notification.where((x) =>
        x.recipientId.eq(student.id)
      ).all();

      const outboxJobs = await suite.db.query(
        suite.db.raw.sql`
          SELECT "id"
          FROM "jobs"
          WHERE "subject_type" = 'notification'
            AND "payload"->>'template' = ${studentNoticeTemplates.schoolRecordCorrection}
        `
          .returnsRow({ id: suite.db.sql.public.jobs.columns.id })
          .build()
      );

      const [notice] = notices;

      expect({
        actorId: audit.actorId === BigInt(setup.actor.userId),
        actorRole: audit.actorRole,
        auditNewValues: audit.newValues,
        auditPreviousValues: audit.previousValues,
        auditReason: audit.reason,
        detail: {
          extensionName: detail.extensionName,
          firstName: detail.firstName,
          middleName: detail.middleName,
          studentId: detail.studentId,
          surname: detail.surname,
        },
        notice: {
          body: notice?.body,
          notificationType: notice?.notificationType,
          subjectType: notice?.subjectType,
          title: notice?.title,
        },
        outboxCount: outboxJobs.length,
        template: studentNoticeTemplates.schoolRecordCorrection,
      }).toStrictEqual({
        actorId: true,
        actorRole: "admin",
        auditNewValues: {
          changes: {
            extensionName: { from: "", to: "Jr." },
            givenName: { from: "Juan", to: "Juana" },
            middleName: { from: "", to: "Santos" },
            studentId: { from: "20270001", to: "20270009" },
            surname: { from: "Reyes", to: "Reyes-Santos" },
          },
          fields: [
            "givenName",
            "middleName",
            "surname",
            "extensionName",
            "studentId",
          ],
          outcome: "done",
          source,
        },
        auditPreviousValues: {
          extensionName: "",
          givenName: "Juan",
          middleName: "",
          studentId: "20270001",
          surname: "Reyes",
        },
        auditReason: reason,
        detail: {
          extensionName: "Jr.",
          firstName: "Juana",
          middleName: "Santos",
          studentId: "20270009",
          surname: "Reyes-Santos",
        },
        notice: {
          body: notice?.body,
          notificationType: "correction_request",
          subjectType: "user",
          title: "Your school record was corrected",
        },
        outboxCount: 1,
        template: "student_school_record_correction",
      });

      const body = notice?.body ?? "";

      expect({
        hidesFieldValues: !body.includes("Juana") && !body.includes("20270009"),
        showsFields: body.includes(
          "First name, Middle name, Surname, Extension name, Student ID"
        ),
        showsReason: body.includes(reason),
        showsSource: body.includes(source),
      }).toStrictEqual({
        hidesFieldValues: true,
        showsFields: true,
        showsReason: true,
        showsSource: true,
      });
    });
  });

  it("clears email verification, revokes sessions, queues proof, and keeps the new email unverified until proof", async () => {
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

      const student = await suite.db.orm.public.User.where((x) =>
        x.slug.eq(created.id)
      ).firstOrThrow();

      await suite.db.orm.public.User.where({ id: student.id }).updateFirst({
        emailVerified: true,
      });

      await suite.db.orm.public.Session.create({
        expiresAt: new Date(Date.now() + 86_400_000),
        token: "student-email-change-session",
        userId: student.id,
      });

      await suite.run(
        saveStudent({
          actor: setup.actor,
          baseUrl: "https://catalyst.example.test",
          correctionReason: "School record corrected the student email address",
          correctionSource: "Official registrar enrollment record",
          email: "juana.reyes@test.local",
          extensionName: "",
          firstName: "Juan",
          id: created.id,
          middleName: "",
          programId: setup.bsceProgram.id,
          sectionCourseId: setup.bsceSectionCourse.id,
          studentId: "20270001",
          surname: "Reyes",
          yearLevel: 3,
        })
      );

      const updated = await suite.db.orm.public.User.where({
        id: student.id,
      }).firstOrThrow();

      const sessionsRows = await suite.db.orm.public.Session.where((x) =>
        x.userId.eq(student.id)
      ).aggregate((a) => ({ total: a.count() }));

      const sessions = sessionsRows.total;

      const verification = await suite.db.orm.public.Verification.where((x) =>
        x.identifier.like("account-correction-email:%")
      ).first();

      const verificationJob = await suite.db.orm.public.Job.where((x) =>
        x.subjectType.eq("authentication")
      ).firstOrThrow();

      const payload = Option.getOrElse(
        Schema.decodeUnknownOption(
          Schema.Struct({
            recipientEmail: Schema.String,
            subject: Schema.String,
            text: Schema.String,
          })
        )(verificationJob.payload),
        () => ({ recipientEmail: "", subject: "", text: "" })
      );

      const { text } = payload;

      const match = /\/verify-email\?token=(?<token>[A-Za-z0-9_-]{43})/u.exec(
        text
      );

      const token = match?.groups?.["token"] ?? "";

      const beforeProof = updated.emailVerified;
      const verified = await suite.run(verifyCorrectionEmail({ token }));

      const afterProof = await suite.db.orm.public.User.where({
        id: student.id,
      }).firstOrThrow();

      const repeated = await suite.run(verifyCorrectionEmail({ token }));

      const remainingRows = await suite.db.orm.public.Verification.where((x) =>
        x.identifier.like("account-correction-email:%")
      ).aggregate((a) => ({ total: a.count() }));

      const remaining = remainingRows.total;

      expect({
        afterProofVerified: afterProof.emailVerified,
        beforeProof,
        payloadRecipient: payload.recipientEmail,
        payloadSubject: payload.subject,
        remaining,
        repeated,
        sessions,
        textHasLink: match !== null,
        updatedEmail: updated.email,
        verificationPresent: verification !== null,
        verificationValuePrefix: verification?.value.startsWith(
          `student-email-change:${String(student.id)}:`
        ),
        verified,
      }).toStrictEqual({
        afterProofVerified: true,
        beforeProof: false,
        payloadRecipient: "juana.reyes@test.local",
        payloadSubject: "Verify your new email address",
        remaining: 0,
        repeated: false,
        sessions: 0,
        textHasLink: true,
        updatedEmail: "juana.reyes@test.local",
        verificationPresent: true,
        verificationValuePrefix: true,
        verified: true,
      });
    });
  });

  it("denies a non-Admin direct student update", async () => {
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

      const student = await suite.db.orm.public.User.where((x) =>
        x.slug.eq(created.id)
      ).firstOrThrow();

      const nonAdmin = {
        ...setup.actor,
        role: "student" as const,
        userId: String(student.id),
      };

      const outcome = await suite.run(
        outcomeOf(
          saveStudent({
            actor: nonAdmin,
            correctionReason: "Attempt direct protected update",
            correctionSource: "Self supplied source",
            ...baseStudent,
            id: created.id,
            programId: setup.bsceProgram.id,
            sectionCourseId: setup.bsceSectionCourse.id,
            surname: "Changed",
            yearLevel: 3,
          })
        )
      );

      const detail = await suite.run(
        getStudent({ actor: setup.actor, id: created.id })
      );

      expect({ outcome, surname: detail.surname }).toStrictEqual({
        outcome: {
          code: "FORBIDDEN",
          message: "You do not have permission for this action.",
        },
        surname: "Reyes",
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

      const programRow = await suite.db.orm.public.Program.where({
        slug: setup.bsceProgram.id,
      }).firstOrThrow();

      const termRow = await suite.db.orm.public.AcademicTerm.where({
        slug: setup.bsceSectionCourse.termId,
      }).firstOrThrow();

      const mismatched = await suite.db.orm.public.Section.create({
        generatedName: "BSCE4Z",
        programId: programRow.id,
        sectionIdentifier: "Z",
        slug: "bsce4z-test-section",
        termId: termRow.id,
        yearLevel: 4,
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

  it("creates selected accounts in one batch and skips ineligible selections", async () => {
    await withTestDatabase(async (suite) => {
      const setup = await setupPrerequisites(suite);

      const makeStudent = async (input: {
        email: string;
        firstName: string;
        studentId: string;
        surname: string;
      }) =>
        await suite.run(
          saveStudent({
            actor: setup.actor,
            email: input.email,
            extensionName: "",
            firstName: input.firstName,
            id: null,
            middleName: "",
            programId: setup.bsceProgram.id,
            sectionCourseId: setup.bsceSectionCourse.id,
            studentId: input.studentId,
            surname: input.surname,
            yearLevel: 3,
          })
        );

      const noEmail = await makeStudent({
        email: "batch.no-email@test.local",
        firstName: "Ana",
        studentId: "20270011",
        surname: "Cruz",
      });
      const eligible = await makeStudent({
        email: "batch.eligible@test.local",
        firstName: "Ben",
        studentId: "20270012",
        surname: "Diaz",
      });
      const queued = await makeStudent({
        email: "batch.queued@test.local",
        firstName: "Cara",
        studentId: "20270013",
        surname: "Enriquez",
      });

      await suite.db.orm.public.User.where({ slug: noEmail.id }).updateFirst({
        email: "20270011@students.invalid",
      });

      const users = await suite.db.orm.public.User.where((x) =>
        x.slug.in([noEmail.id, eligible.id, queued.id])
      )
        .select("id", "slug")
        .all();
      const userIdBySlug = new Map(
        users.map((user) => [String(user.slug), user.id])
      );
      const queuedUserId = userIdBySlug.get(queued.id);

      if (queuedUserId === undefined) {
        throw new Error("Missing queued student user.");
      }

      await suite.db.orm.public.Job.create({
        idempotencyKey: `activation:${String(queuedUserId)}`,
        jobType: "email_notification",
        subjectId: queuedUserId,
        subjectType: "activation",
      });

      const releaseAt = new Date(Date.now() + 86_400_000);
      const batch = await suite.run(
        createStudentAccounts({
          actor: setup.actor,
          profileIds: [
            eligible.id,
            eligible.id,
            "  ",
            noEmail.id,
            queued.id,
            "missing-student",
          ],
          releaseAt,
        })
      );

      expect({
        created: batch.created.map((row) => ({
          email: row.email,
          name: row.name,
          profileId: row.profileId,
          studentId: row.studentId,
        })),
        skipped: batch.skipped.toSorted((a, b) =>
          a.profileId.localeCompare(b.profileId)
        ),
      }).toStrictEqual({
        created: [
          {
            email: "batch.eligible@test.local",
            name: "Ben Diaz",
            profileId: eligible.id,
            studentId: "20270012",
          },
        ],
        skipped: [
          {
            profileId: noEmail.id,
            reason: "The student holds no email.",
            studentId: "20270011",
          },
          {
            profileId: queued.id,
            reason: "The account already exists.",
            studentId: "20270013",
          },
        ].toSorted((a, b) => a.profileId.localeCompare(b.profileId)),
      });

      const eligibleUserId = userIdBySlug.get(eligible.id);

      if (eligibleUserId === undefined) {
        throw new Error("Missing eligible student user.");
      }

      const jobs = await suite.db.orm.public.Job.where((x) =>
        x.subjectType.eq("activation")
      )
        .orderBy([(x) => x.id.asc()])
        .all();
      const audits = await suite.db.orm.public.AuditLog.where((x) =>
        x.action.eq("account.created")
      ).all();

      expect({
        audit: audits.map((audit) => ({
          actorId: String(audit.actorId),
          actorRole: audit.actorRole,
          entitySlug: audit.entitySlug,
          entityType: audit.entityType,
          newValues: audit.newValues,
          previousValues: audit.previousValues,
          reason: audit.reason,
          requestId: audit.requestId,
        })),
        jobs: jobs.map((job) => ({
          idempotencyKey: job.idempotencyKey,
          jobType: job.jobType,
          nextAttemptAt: job.nextAttemptAt?.toISOString() ?? null,
          subjectId: String(job.subjectId),
          subjectType: job.subjectType,
        })),
      }).toStrictEqual({
        audit: [
          {
            actorId: setup.actor.userId,
            actorRole: "admin",
            entitySlug: eligible.id,
            entityType: "user",
            newValues: { outcome: "done", studentId: "20270012" },
            previousValues: null,
            reason: null,
            requestId: null,
          },
        ],
        jobs: [
          {
            idempotencyKey: `activation:${String(queuedUserId)}`,
            jobType: "email_notification",
            nextAttemptAt: null,
            subjectId: String(queuedUserId),
            subjectType: "activation",
          },
          {
            idempotencyKey: `activation:${String(eligibleUserId)}`,
            jobType: "email_notification",
            nextAttemptAt: releaseAt.toISOString(),
            subjectId: String(eligibleUserId),
            subjectType: "activation",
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
      await expect(
        suite.db.orm.public.Job.aggregate((a) => ({ total: a.count() })).then(
          (r) => r.total
        )
      ).resolves.toBe(0);
      await expect(
        suite.db.orm.public.Enrollment.aggregate((a) => ({
          total: a.count(),
        })).then((r) => r.total)
      ).resolves.toBe(0);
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

  it("searches and paginates the roster with total counts and full row fields", async () => {
    await withTestDatabase(async (suite) => {
      const setup = await setupPrerequisites(suite);

      const create = async (input: {
        email: string;
        firstName: string;
        programId: string;
        sectionCourseId: string;
        studentId: string;
        surname: string;
        yearLevel: number;
      }) =>
        await suite.run(
          saveStudent({
            actor: setup.actor,
            email: input.email,
            extensionName: "",
            firstName: input.firstName,
            id: null,
            middleName: "",
            programId: input.programId,
            sectionCourseId: input.sectionCourseId,
            status: "enrolled",
            studentId: input.studentId,
            surname: input.surname,
            yearLevel: input.yearLevel,
          })
        );

      await create({
        email: "juan.reyes@test.local",
        firstName: "Juan",
        programId: setup.bsceProgram.id,
        sectionCourseId: setup.bsceSectionCourse.id,
        studentId: "20270001",
        surname: "Reyes",
        yearLevel: 3,
      });

      const maria = await create({
        email: "maria.santos@test.local",
        firstName: "Maria",
        programId: setup.bsceProgram.id,
        sectionCourseId: setup.bsceSectionCourse.id,
        studentId: "20270002",
        surname: "Santos",
        yearLevel: 3,
      });

      await create({
        email: "ana.garcia@test.local",
        firstName: "Ana",
        programId: setup.bsaProgram.id,
        sectionCourseId: setup.bsaSectionCourse.id,
        studentId: "20270003",
        surname: "Garcia",
        yearLevel: 4,
      });

      const firstPage = await suite.run(
        listStudentsPage({
          actor: setup.actor,
          page: 1,
          search: "",
          size: 2,
        })
      );

      expect({
        page: firstPage.page,
        pageCount: firstPage.pageCount,
        rows: firstPage.rows.map((row) => row.studentId),
        size: firstPage.size,
        total: firstPage.total,
      }).toStrictEqual({
        page: 1,
        pageCount: 2,
        rows: ["20270003", "20270001"],
        size: 2,
        total: 3,
      });

      const allRows = await suite.run(listStudents({ actor: setup.actor }));
      expect(firstPage.rows).toStrictEqual(
        allRows.filter((row) => row.studentId !== "20270002")
      );

      const secondPage = await suite.run(
        listStudentsPage({
          actor: setup.actor,
          page: 99,
          search: "",
          size: 2,
        })
      );

      expect({
        page: secondPage.page,
        pageCount: secondPage.pageCount,
        rows: secondPage.rows.map((row) => row.studentId),
        total: secondPage.total,
      }).toStrictEqual({
        page: 2,
        pageCount: 2,
        rows: ["20270002"],
        total: 3,
      });

      const searches: [string, string[]][] = [
        ["juan", ["20270001"]],
        ["MARIA SANTOS", ["20270002"]],
        ["20270003", ["20270003"]],
        ["maria.santos@test", ["20270002"]],
        ["bsce", ["20270001", "20270002"]],
        ["bsa4a", ["20270003"]],
        ["bsce3a", ["20270001", "20270002"]],
        ["%", []],
        ["_", []],
        ["@students.invalid", []],
      ];

      for (const [search, expected] of searches) {
        const result = await suite.run(
          listStudentsPage({
            actor: setup.actor,
            page: 1,
            search,
            size: 20,
          })
        );

        expect({
          rows: result.rows.map((row) => row.studentId),
          total: result.total,
        }).toStrictEqual({ rows: expected, total: expected.length });
      }

      const empty = await suite.run(
        listStudentsPage({
          actor: setup.actor,
          page: 5,
          search: "no-such-student",
          size: 10,
        })
      );

      expect({
        page: empty.page,
        pageCount: empty.pageCount,
        rows: empty.rows,
        total: empty.total,
      }).toStrictEqual({ page: 1, pageCount: 1, rows: [], total: 0 });

      const latestEnrollment = await suite.run(
        saveStudent({
          actor: setup.actor,
          email: "maria.santos@test.local",
          extensionName: "",
          firstName: "Maria",
          id: maria.id,
          middleName: "",
          programId: setup.bsaProgram.id,
          sectionCourseId: setup.bsaSectionCourse.id,
          status: "enrolled",
          studentId: "20270002",
          surname: "Santos",
          yearLevel: 4,
        })
      );

      expect(latestEnrollment.id).toBe(maria.id);

      const switched = await suite.run(
        listStudentsPage({
          actor: setup.actor,
          page: 1,
          search: "bsce",
          size: 20,
        })
      );

      expect(switched.rows.map((row) => row.studentId)).toStrictEqual([
        "20270001",
      ]);
    });
  });

  it("keeps roster page queries scoped to the viewer role", async () => {
    await withTestDatabase(async (suite) => {
      const setup = await setupPrerequisites(suite);

      const termStudent = await suite.run(
        saveStudent({
          actor: setup.actor,
          ...baseStudent,
          email: "term-one@test.local",
          id: null,
          programId: setup.bsceProgram.id,
          sectionCourseId: setup.bsceSectionCourse.id,
          studentId: "20271001",
          yearLevel: 3,
        })
      );

      const secondTerm = await suite.run(
        createTerm({
          actor: setup.actor,
          endsAt: "2028-12-18",
          semester: "first",
          startsAt: "2028-08-16",
          state: "planned",
        })
      );

      const secondSection = await suite.run(
        createSection({
          actor: setup.actor,
          programCode: "bsce",
          sectionLetter: "A",
          termCode: secondTerm.code,
        })
      );

      const programRow = await suite.db.orm.public.Program.where((x) =>
        x.slug.eq(setup.bsceProgram.id)
      ).firstOrThrow();

      const sectionRow = await suite.db.orm.public.Section.where((x) =>
        x.slug.eq(secondSection.id)
      ).firstOrThrow();

      const termRow = await suite.db.orm.public.AcademicTerm.where((x) =>
        x.slug.eq(secondTerm.id)
      ).firstOrThrow();

      const otherTermStudent = await suite.db.orm.public.User.create({
        email: "term-two@test.local",
        givenName: "Other",
        institutionId: BigInt(setup.institutionId),
        name: "Other Term Student",
        role: "student",
        slug: "other-term-student",
        status: "active",
        surname: "Student",
      });

      await suite.db.orm.public.StudentProfile.create({
        studentId: "20281001",
        userId: otherTermStudent.id,
      });
      await suite.db.orm.public.Enrollment.create({
        programId: programRow.id,
        sectionId: sectionRow.id,
        slug: "other-term-enrollment",
        studentId: otherTermStudent.id,
        termId: termRow.id,
        yearLevel: 3,
      });

      const adviserActor: Actor = {
        assignmentId: setup.adviserUser.slug,
        role: "adviser",
        scopeId: setup.institutionId,
        scopeType: "institution",
        userId: String(setup.adviserUser.id),
      };

      const adviserPage = await suite.run(
        listStudentsPage({
          actor: adviserActor,
          page: 1,
          search: "",
          size: 20,
        })
      );

      expect({
        rows: adviserPage.rows.map((row) => row.id),
        total: adviserPage.total,
      }).toStrictEqual({ rows: [termStudent.id], total: 1 });

      const hiddenSearch = await suite.run(
        listStudentsPage({
          actor: adviserActor,
          page: 1,
          search: "20281001",
          size: 20,
        })
      );

      expect(hiddenSearch.total).toBe(0);

      const detail = await suite.run(
        getStudent({ actor: setup.actor, id: termStudent.id })
      );

      const studentActor: Actor = {
        assignmentId: detail.id,
        role: "student",
        scopeId: setup.institutionId,
        scopeType: "institution",
        userId: detail.userId ?? "",
      };

      const ownPage = await suite.run(
        listStudentsPage({
          actor: studentActor,
          page: 1,
          search: "",
          size: 20,
        })
      );

      expect({
        rows: ownPage.rows.map((row) => row.id),
        total: ownPage.total,
      }).toStrictEqual({ rows: [termStudent.id], total: 1 });
    });
  });
});
