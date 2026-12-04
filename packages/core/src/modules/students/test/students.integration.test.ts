import { createStudentAccounts } from "@core/modules/students/application/student-accounts";
import {
  importStudents,
  previewStudentImport,
} from "@core/modules/students/application/student-import";
import { saveStudent } from "@core/modules/students/application/student-records";
import type { SaveStudentInput } from "@core/modules/students/application/student-records";
import { csvColumns } from "@core/modules/students/students.public";
import { withTestDatabase } from "@core/test/harness/database";
import type { MinimumSeed } from "@core/test/harness/minimum.fixture";
import { seedMinimum } from "@core/test/harness/minimum.fixture";
import {
  seedLivePlacement,
  seedProgram,
  seedSectionCourse,
  seedStudent,
  studentId,
} from "@core/test/harness/students.fixture";
import { Effect } from "effect";
import { describe, expect, it } from "vitest";

const codeOf = <A, E extends { code: string }, R>(
  effect: Effect.Effect<A, E, R>
) =>
  effect.pipe(
    Effect.match({
      onFailure: (error) => error.code,
      onSuccess: () => "done",
    })
  );

const csvFile = (...rows: string[]) =>
  [csvColumns.join(","), ...rows].join("\n");

const csvRow = (input: {
  email?: string;
  extensionName?: string;
  firstName?: string;
  middleName?: string;
  program?: string;
  sectionCourse?: string;
  studentId?: string;
  surname?: string;
  yearLevel?: string;
}) =>
  [
    input.studentId ?? studentId(),
    input.firstName ?? "Nina",
    input.middleName ?? "Cruz",
    input.surname ?? "Student",
    input.extensionName ?? "",
    input.yearLevel ?? "3",
    input.program ?? "BSCE",
    input.sectionCourse ?? "BSCE3A OJT",
    input.email ?? "",
  ].join(",");

const studentInput = (
  seed: MinimumSeed,
  overrides: Partial<SaveStudentInput> = {}
) => ({
  actor: seed.adminActor,
  email: `${Math.random().toString(36).slice(2, 10)}@test.local`,
  extensionName: "",
  firstName: "Nina",
  middleName: "Cruz",
  programId: seed.programId,
  sectionCourseId: seed.sectionCourseId,
  studentId: studentId(),
  surname: "Student",
  yearLevel: 3,
  ...overrides,
});

describe("student record", () => {
  it("saves the nine fields with the enrollment and one audit row", async () => {
    await withTestDatabase(async ({ db, run }) => {
      const seed = await seedMinimum(db);

      const input = studentInput(seed, {
        email: "nina.santos@test.local",
        extensionName: "Jr.",
        firstName: "Nina",
        middleName: "Clara",
        surname: "Santos",
      });

      const saved = await run(saveStudent(input));

      const profile = await db.studentProfile.findUniqueOrThrow({
        where: { id: saved.id },
        include: { enrollments: true },
      });

      const audits = await db.auditEvent.findMany({
        where: { action: "student.create", targetId: saved.id },
      });

      expect({
        email: profile.email,
        extensionName: profile.extensionName,
        firstName: profile.firstName,
        lastName: profile.lastName,
        middleName: profile.middleName,
        programId: profile.programId,
        studentId: profile.studentId,
        userId: profile.userId,
        yearLevel: profile.yearLevel,
      }).toStrictEqual({
        email: "nina.santos@test.local",
        extensionName: "Jr.",
        firstName: "Nina",
        lastName: "Santos",
        middleName: "Clara",
        programId: seed.programId,
        studentId: input.studentId,
        userId: null,
        yearLevel: 3,
      });
      expect(profile.enrollments).toMatchObject([
        { sectionCourseId: seed.sectionCourseId, status: "active" },
      ]);
      expect(audits).toMatchObject([{ outcome: "done" }]);
    });
  });

  it("refuses a year that does not match the program OJT year", async () => {
    await withTestDatabase(async ({ db, run }) => {
      const seed = await seedMinimum(db);
      const input = studentInput(seed, { yearLevel: 4 });

      const outcome = await run(codeOf(saveStudent(input)));

      expect(outcome).toBe("VALIDATION");
      await expect(db.studentProfile.count()).resolves.toBe(0);
    });
  });

  it("updates the nine fields with the enrollment and one audit row", async () => {
    await withTestDatabase(async ({ db, run }) => {
      const seed = await seedMinimum(db);
      const saved = await run(saveStudent(studentInput(seed)));

      const programId = await seedProgram(db, seed, {
        code: "BSEE",
        ojtStartYear: 4,
      });

      const sectionCourseId = await seedSectionCourse(db, seed, {
        programId,
        sectionCode: "BSEE4A",
        termId: seed.termId,
        yearLevel: 4,
      });

      const held = studentId();

      await run(
        saveStudent(
          studentInput(seed, {
            email: "rosa.reyes@test.local",
            extensionName: "III",
            firstName: "Rosa",
            id: saved.id,
            middleName: "Dela",
            programId,
            sectionCourseId,
            studentId: held,
            surname: "Reyes",
            yearLevel: 4,
          })
        )
      );

      const profile = await db.studentProfile.findUniqueOrThrow({
        where: { id: saved.id },
        include: {
          enrollments: { where: { status: "active" } },
        },
      });

      const audits = await db.auditEvent.findMany({
        where: { action: "student.update", targetId: saved.id },
      });

      expect({
        email: profile.email,
        extensionName: profile.extensionName,
        firstName: profile.firstName,
        lastName: profile.lastName,
        middleName: profile.middleName,
        programId: profile.programId,
        studentId: profile.studentId,
        yearLevel: profile.yearLevel,
      }).toStrictEqual({
        email: "rosa.reyes@test.local",
        extensionName: "III",
        firstName: "Rosa",
        lastName: "Reyes",
        middleName: "Dela",
        programId,
        studentId: held,
        yearLevel: 4,
      });
      expect(profile.enrollments).toMatchObject([{ sectionCourseId }]);
      expect(audits).toMatchObject([{ outcome: "done" }]);
    });
  });

  it("refuses an update year that does not match the program OJT year", async () => {
    await withTestDatabase(async ({ db, run }) => {
      const seed = await seedMinimum(db);
      const saved = await run(saveStudent(studentInput(seed)));
      const input = studentInput(seed, { id: saved.id, yearLevel: 4 });

      const outcome = await run(codeOf(saveStudent(input)));

      const profile = await db.studentProfile.findUniqueOrThrow({
        where: { id: saved.id },
      });

      expect(outcome).toBe("VALIDATION");
      expect(profile.yearLevel).toBe(3);
      expect(profile.studentId).not.toBe(input.studentId);
      await expect(
        db.auditEvent.count({
          where: { action: "student.update", targetId: saved.id },
        })
      ).resolves.toBe(0);
    });
  });

  it("refuses a student ID that is not eight digits", async () => {
    await withTestDatabase(async ({ db, run }) => {
      const seed = await seedMinimum(db);
      const input = studentInput(seed, { studentId: "1234567" });

      const outcome = await run(codeOf(saveStudent(input)));

      expect(outcome).toBe("VALIDATION");
      await expect(db.studentProfile.count()).resolves.toBe(0);
    });
  });

  it("refuses a second active record with the same student ID", async () => {
    await withTestDatabase(async ({ db, run }) => {
      const seed = await seedMinimum(db);
      const held = studentId();
      await run(saveStudent(studentInput(seed, { studentId: held })));

      const outcome = await run(
        codeOf(saveStudent(studentInput(seed, { studentId: held })))
      );

      expect(outcome).toBe("CONFLICT");
      await expect(db.studentProfile.count()).resolves.toBe(1);
    });
  });
});

describe("student import", () => {
  it("previews the valid row and the row error", async () => {
    await withTestDatabase(async ({ db, run }) => {
      const seed = await seedMinimum(db);

      const csv = csvFile(
        csvRow({ email: "nina@test.local" }),
        csvRow({ studentId: "123", program: "BSNOPE" })
      );

      const preview = await run(
        previewStudentImport({ actor: seed.adminActor, csv })
      );

      expect({
        failed: preview.failed,
        firstErrors: preview.rows[0]?.errors ?? [],
        firstStatus: preview.rows[0]?.status,
        secondStatus: preview.rows[1]?.status,
        valid: preview.valid,
      }).toStrictEqual({
        failed: 1,
        firstErrors: [],
        firstStatus: "created",
        secondStatus: "failed",
        valid: 1,
      });
      expect(preview.rows[1]?.errors.length).toBeGreaterThan(0);
      await expect(db.studentProfile.count()).resolves.toBe(0);
    });
  });

  it("saves the valid rows with no account and one audit row for each", async () => {
    await withTestDatabase(async ({ db, run }) => {
      const seed = await seedMinimum(db);

      const csv = csvFile(
        csvRow({ email: "nina@test.local" }),
        csvRow({ firstName: "Bo" })
      );

      const result = await run(importStudents({ actor: seed.adminActor, csv }));

      const profiles = await db.studentProfile.findMany({
        include: { enrollments: true },
      });

      const audits = await db.auditEvent.findMany({
        where: { action: "student.import_create" },
      });

      expect({
        auditCount: audits.length,
        created: result.created,
        failed: result.failed,
        profileCount: profiles.length,
      }).toStrictEqual({
        auditCount: 2,
        created: 2,
        failed: 0,
        profileCount: 2,
      });
      expect({
        accounts: profiles.every((row) => row.userId === null),
        enrollments: profiles.every((row) => row.enrollments.length === 1),
      }).toStrictEqual({ accounts: true, enrollments: true });
      await expect(db.user.count()).resolves.toBe(3);
    });
  });

  it("refuses a row while the student holds a live placement", async () => {
    await withTestDatabase(async ({ db, run }) => {
      const seed = await seedMinimum(db);
      const student = await seedStudent(db, seed, { firstName: "Nina" });
      await seedLivePlacement(db, seed, student.id);

      const csv = csvFile(
        csvRow({ firstName: "Renamed", studentId: student.studentId })
      );

      const result = await run(importStudents({ actor: seed.adminActor, csv }));

      const profile = await db.studentProfile.findUniqueOrThrow({
        where: { id: student.id },
      });

      expect({
        created: result.created,
        failed: result.failed,
        updated: result.updated,
      }).toStrictEqual({ created: 0, failed: 1, updated: 0 });
      expect(result.rows[0]?.errors).toContain(
        "The student holds a live placement."
      );
      expect(profile.firstName).toBe("Nina");
      await expect(
        db.auditEvent.count({
          where: { action: "student.import_update" },
        })
      ).resolves.toBe(0);
    });
  });

  it("updates the name and the contact data on the second import", async () => {
    await withTestDatabase(async ({ db, run }) => {
      const seed = await seedMinimum(db);
      const held = studentId();
      await run(
        importStudents({
          actor: seed.adminActor,
          csv: csvFile(
            csvRow({
              email: "before@test.local",
              firstName: "Nina",
              studentId: held,
              surname: "Student",
            })
          ),
        })
      );

      const second = await run(
        importStudents({
          actor: seed.adminActor,
          csv: csvFile(
            csvRow({
              email: "after@test.local",
              firstName: "Nina",
              middleName: "Clara",
              studentId: held,
              surname: "Santos",
            })
          ),
        })
      );

      const profiles = await db.studentProfile.findMany();

      expect({
        created: second.created,
        profileCount: profiles.length,
        updated: second.updated,
      }).toStrictEqual({ created: 0, profileCount: 1, updated: 1 });
      expect({
        email: profiles[0]?.email,
        lastName: profiles[0]?.lastName,
        middleName: profiles[0]?.middleName,
      }).toStrictEqual({
        email: "after@test.local",
        lastName: "Santos",
        middleName: "Clara",
      });
      await expect(
        db.auditEvent.count({
          where: { action: "student.import_update" },
        })
      ).resolves.toBe(1);
    });
  });

  it("refuses a file whose header does not match the template", async () => {
    await withTestDatabase(async ({ db, run }) => {
      const seed = await seedMinimum(db);

      const outcome = await run(
        codeOf(importStudents({ actor: seed.adminActor, csv: "name,id\nA,1" }))
      );

      expect(outcome).toBe("VALIDATION");
      await expect(db.studentProfile.count()).resolves.toBe(0);
    });
  });
});

describe("student accounts", () => {
  it("creates one account for each selected student and skips the rows without an email", async () => {
    await withTestDatabase(async ({ db, run }) => {
      const seed = await seedMinimum(db);
      const withEmail = await seedStudent(db, seed, { firstName: "Nina" });
      const withoutEmail = await seedStudent(db, seed, { email: null });

      const batch = await run(
        createStudentAccounts({
          actor: seed.adminActor,
          profileIds: [withEmail.id, withoutEmail.id],
        })
      );

      const account = await db.account.findFirstOrThrow({
        where: { user: { email: withEmail.email ?? "" } },
      });

      const profile = await db.studentProfile.findUniqueOrThrow({
        where: { id: withEmail.id },
      });

      const assignment = await db.userRoleAssignment.findFirstOrThrow({
        where: { userId: account.userId },
      });

      const audits = await db.auditEvent.findMany({
        where: { action: "account.created" },
      });

      expect({
        createdCount: batch.created.length,
        studentId: batch.created[0]?.studentId,
      }).toStrictEqual({ createdCount: 1, studentId: withEmail.studentId });
      expect(batch.created[0]?.password.length).toBeGreaterThan(10);
      expect({
        reason: batch.skipped[0]?.reason,
        skippedCount: batch.skipped.length,
      }).toStrictEqual({
        reason: "The student holds no email.",
        skippedCount: 1,
      });
      expect({
        auditCount: audits.length,
        role: assignment.role,
        scopeId: assignment.scopeId,
        scopeType: assignment.scopeType,
        userId: profile.userId,
      }).toStrictEqual({
        auditCount: 1,
        role: "STUDENT",
        scopeId: seed.programId,
        scopeType: "PROGRAM",
        userId: account.userId,
      });
    });
  });

  it("forces a password change at the first sign-in", async () => {
    await withTestDatabase(async ({ db, run }) => {
      const seed = await seedMinimum(db);
      const student = await seedStudent(db, seed);

      const batch = await run(
        createStudentAccounts({
          actor: seed.adminActor,
          profileIds: [student.id],
        })
      );

      const user = await db.user.findFirstOrThrow({
        where: { email: student.email ?? "" },
      });

      expect(batch.created).toHaveLength(1);
      expect(user.mustChangePassword).toBeTruthy();
      expect(user.emailVerified).toBeTruthy();
    });
  });

  it("skips a student that holds an account already", async () => {
    await withTestDatabase(async ({ db, run }) => {
      const seed = await seedMinimum(db);
      const student = await seedStudent(db, seed);
      await run(
        createStudentAccounts({
          actor: seed.adminActor,
          profileIds: [student.id],
        })
      );

      const second = await run(
        createStudentAccounts({
          actor: seed.adminActor,
          profileIds: [student.id],
        })
      );

      expect(second.created).toHaveLength(0);
      expect(second.skipped).toHaveLength(1);
      expect(second.skipped[0]?.reason).toBe("The account already exists.");
      await expect(db.user.count()).resolves.toBe(4);
    });
  });

  it("refuses an empty selection", async () => {
    await withTestDatabase(async ({ db, run }) => {
      const seed = await seedMinimum(db);

      const outcome = await run(
        codeOf(
          createStudentAccounts({ actor: seed.adminActor, profileIds: [] })
        )
      );

      expect(outcome).toBe("VALIDATION");
      await expect(
        db.auditEvent.count({ where: { action: "account.created" } })
      ).resolves.toBe(0);
    });
  });
});
