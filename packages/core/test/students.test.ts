import { Effect } from "effect";
import { describe, expect, it } from "vitest";

import { createStudentAccounts } from "../src/modules/students/application/student-accounts";
import {
  importStudents,
  previewStudentImport,
} from "../src/modules/students/application/student-import";
import { saveStudent } from "../src/modules/students/application/student-records";
import type { SaveStudentInput } from "../src/modules/students/application/student-records";
import { csvColumns } from "../src/modules/students/students.public";
import { withTestDatabase } from "./harness/database";
import type { MinimumSeed } from "./harness/fixtures";
import { seedMinimum } from "./harness/fixtures";
import {
  seedLivePlacement,
  seedProgram,
  seedSectionCourse,
  seedStudent,
  studentId,
} from "./harness/students-fixtures";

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
): SaveStudentInput => ({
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
  it("saves the nine fields with the enrollment and one audit row", () =>
    withTestDatabase(async ({ db, run }) => {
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

      expect(profile.studentId).toBe(input.studentId);
      expect(profile.firstName).toBe("Nina");
      expect(profile.middleName).toBe("Clara");
      expect(profile.lastName).toBe("Santos");
      expect(profile.extensionName).toBe("Jr.");
      expect(profile.yearLevel).toBe(3);
      expect(profile.programId).toBe(seed.programId);
      expect(profile.email).toBe("nina.santos@test.local");
      expect(profile.userId).toBeNull();
      expect(profile.enrollments).toHaveLength(1);
      expect(profile.enrollments[0]?.sectionCourseId).toBe(
        seed.sectionCourseId
      );
      expect(profile.enrollments[0]?.status).toBe("active");
      expect(audits).toHaveLength(1);
      expect(audits[0]?.outcome).toBe("done");
    }));

  it("refuses a year that does not match the program OJT year", () =>
    withTestDatabase(async ({ db, run }) => {
      const seed = await seedMinimum(db);
      const input = studentInput(seed, { yearLevel: 4 });

      const outcome = await run(codeOf(saveStudent(input)));

      expect(outcome).toBe("VALIDATION");
      expect(await db.studentProfile.count()).toBe(0);
    }));

  it("updates the nine fields with the enrollment and one audit row", () =>
    withTestDatabase(async ({ db, run }) => {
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

      expect(profile.studentId).toBe(held);
      expect(profile.firstName).toBe("Rosa");
      expect(profile.middleName).toBe("Dela");
      expect(profile.lastName).toBe("Reyes");
      expect(profile.extensionName).toBe("III");
      expect(profile.yearLevel).toBe(4);
      expect(profile.programId).toBe(programId);
      expect(profile.email).toBe("rosa.reyes@test.local");
      expect(profile.enrollments).toHaveLength(1);
      expect(profile.enrollments[0]?.sectionCourseId).toBe(sectionCourseId);
      expect(audits).toHaveLength(1);
      expect(audits[0]?.outcome).toBe("done");
    }));

  it("refuses an update year that does not match the program OJT year", () =>
    withTestDatabase(async ({ db, run }) => {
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
      expect(
        await db.auditEvent.count({
          where: { action: "student.update", targetId: saved.id },
        })
      ).toBe(0);
    }));

  it("refuses a student ID that is not eight digits", () =>
    withTestDatabase(async ({ db, run }) => {
      const seed = await seedMinimum(db);
      const input = studentInput(seed, { studentId: "1234567" });

      const outcome = await run(codeOf(saveStudent(input)));

      expect(outcome).toBe("VALIDATION");
      expect(await db.studentProfile.count()).toBe(0);
    }));

  it("refuses a second active record with the same student ID", () =>
    withTestDatabase(async ({ db, run }) => {
      const seed = await seedMinimum(db);
      const held = studentId();
      await run(saveStudent(studentInput(seed, { studentId: held })));

      const outcome = await run(
        codeOf(saveStudent(studentInput(seed, { studentId: held })))
      );

      expect(outcome).toBe("CONFLICT");
      expect(await db.studentProfile.count()).toBe(1);
    }));
});

describe("student import", () => {
  it("previews the valid row and the row error", () =>
    withTestDatabase(async ({ db, run }) => {
      const seed = await seedMinimum(db);
      const csv = csvFile(
        csvRow({ email: "nina@test.local" }),
        csvRow({ studentId: "123", program: "BSNOPE" })
      );

      const preview = await run(
        previewStudentImport({ actor: seed.adminActor, csv })
      );

      expect(preview.valid).toBe(1);
      expect(preview.failed).toBe(1);
      expect(preview.rows[0]?.status).toBe("created");
      expect(preview.rows[0]?.errors).toEqual([]);
      expect(preview.rows[1]?.status).toBe("failed");
      expect(preview.rows[1]?.errors.length).toBeGreaterThan(0);
      expect(await db.studentProfile.count()).toBe(0);
    }));

  it("saves the valid rows with no account and one audit row for each", () =>
    withTestDatabase(async ({ db, run }) => {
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

      expect(result.created).toBe(2);
      expect(result.failed).toBe(0);
      expect(profiles).toHaveLength(2);
      expect(profiles.every((row) => row.userId === null)).toBe(true);
      expect(profiles.every((row) => row.enrollments.length === 1)).toBe(true);
      expect(audits).toHaveLength(2);
      expect(await db.user.count()).toBe(3);
    }));

  it("refuses a row while the student holds a live placement", () =>
    withTestDatabase(async ({ db, run }) => {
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

      expect(result.failed).toBe(1);
      expect(result.created).toBe(0);
      expect(result.updated).toBe(0);
      expect(result.rows[0]?.errors).toContain(
        "The student holds a live placement."
      );
      expect(profile.firstName).toBe("Nina");
      expect(
        await db.auditEvent.count({
          where: { action: "student.import_update" },
        })
      ).toBe(0);
    }));

  it("updates the name and the contact data on the second import", () =>
    withTestDatabase(async ({ db, run }) => {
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

      expect(second.updated).toBe(1);
      expect(second.created).toBe(0);
      expect(profiles).toHaveLength(1);
      expect(profiles[0]?.lastName).toBe("Santos");
      expect(profiles[0]?.middleName).toBe("Clara");
      expect(profiles[0]?.email).toBe("after@test.local");
      expect(
        await db.auditEvent.count({
          where: { action: "student.import_update" },
        })
      ).toBe(1);
    }));

  it("refuses a file whose header does not match the template", () =>
    withTestDatabase(async ({ db, run }) => {
      const seed = await seedMinimum(db);

      const outcome = await run(
        codeOf(importStudents({ actor: seed.adminActor, csv: "name,id\nA,1" }))
      );

      expect(outcome).toBe("VALIDATION");
      expect(await db.studentProfile.count()).toBe(0);
    }));
});

describe("student accounts", () => {
  it("creates one account for each selected student and skips the rows without an email", () =>
    withTestDatabase(async ({ db, run }) => {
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

      expect(batch.created).toHaveLength(1);
      expect(batch.created[0]?.studentId).toBe(withEmail.studentId);
      expect(batch.created[0]?.password.length).toBeGreaterThan(10);
      expect(batch.skipped).toHaveLength(1);
      expect(batch.skipped[0]?.reason).toBe("The student holds no email.");
      expect(profile.userId).toBe(account.userId);
      expect(assignment.role).toBe("STUDENT");
      expect(assignment.scopeType).toBe("PROGRAM");
      expect(assignment.scopeId).toBe(seed.programId);
      expect(audits).toHaveLength(1);
    }));

  it("forces a password change at the first sign-in", () =>
    withTestDatabase(async ({ db, run }) => {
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
      expect(user.mustChangePassword).toBe(true);
      expect(user.emailVerified).toBe(true);
    }));

  it("skips a student that holds an account already", () =>
    withTestDatabase(async ({ db, run }) => {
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
      expect(await db.user.count()).toBe(4);
    }));

  it("refuses an empty selection", () =>
    withTestDatabase(async ({ db, run }) => {
      const seed = await seedMinimum(db);

      const outcome = await run(
        codeOf(
          createStudentAccounts({ actor: seed.adminActor, profileIds: [] })
        )
      );

      expect(outcome).toBe("VALIDATION");
      expect(
        await db.auditEvent.count({ where: { action: "account.created" } })
      ).toBe(0);
    }));
});
