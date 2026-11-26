import type { Database } from "../../src/index";
import {
  EnrollmentStatus,
  RoleScope,
  UserRole,
  UserState,
} from "../generated/client";
import {
  ADMIN,
  ADVISERS,
  AUDITORS,
  EMPLOYERS,
  SECTIONS,
  STUDENTS,
} from "./fixtures";
import { DEFAULT_PASSWORD, hashPassword } from "./password";
import type {
  Academics,
  AccountView,
  EmployerView,
  SeedPeople,
  StudentView,
} from "./types";
import { addDays, getOrThrow, newId } from "./utils";

interface AccountInput {
  email: string;
  key: string;
  name: string;
  username?: string;
}

export const seedAccounts = async (db: Database): Promise<SeedPeople> => {
  const inputs: AccountInput[] = [
    { key: "admin", ...ADMIN },
    ...STUDENTS.map((student) => ({
      email: student.email,
      key: student.key,
      name: student.name,
      username: student.studentId,
    })),
    ...EMPLOYERS.map((employer) => ({
      email: employer.email,
      key: employer.key,
      name: employer.name,
    })),
    ...AUDITORS.map((auditor) => ({
      email: auditor.email,
      key: auditor.key,
      name: auditor.name,
    })),
    ...ADVISERS.map((adviser) => ({
      email: adviser.email,
      key: adviser.key,
      name: adviser.name,
    })),
  ];

  const accounts = new Map<string, AccountView>();
  const userRows = [];

  for (const input of inputs) {
    const account = { email: input.email, id: newId(), name: input.name };
    accounts.set(input.key, account);
    userRows.push({
      email: input.email,
      emailVerified: true,
      id: account.id,
      mustChangePassword: false,
      name: input.name,
      state: UserState.active,
      username: input.username ?? null,
    });
  }

  await db.user.createMany({ data: userRows });

  const passwordHash = await hashPassword(DEFAULT_PASSWORD);
  const accountRows = [];

  for (const account of accounts.values()) {
    accountRows.push({
      accountId: account.id,
      id: newId(),
      password: passwordHash,
      providerId: "credential",
      userId: account.id,
    });
  }

  await db.account.createMany({ data: accountRows });

  return {
    admin: getOrThrow(accounts, "admin"),
    advisers: ADVISERS.map((fixture) => ({
      fixture,
      user: getOrThrow(accounts, fixture.key),
    })),
    auditors: AUDITORS.map((fixture) => ({
      fixture,
      user: getOrThrow(accounts, fixture.key),
    })),
    employers: EMPLOYERS.map((fixture) => ({
      fixture,
      user: getOrThrow(accounts, fixture.key),
    })),
    students: STUDENTS.map((fixture) => ({
      fixture,
      user: getOrThrow(accounts, fixture.key),
    })),
  };
};

export const seedStudentProfiles = async (
  db: Database,
  people: SeedPeople,
  academics: Academics
): Promise<StudentView[]> => {
  const sectionFixtures = new Map(
    SECTIONS.map((section) => [section.code, section])
  );
  const profileRows = [];
  const enrollmentRows = [];
  const views: StudentView[] = [];

  for (const student of people.students) {
    const program = getOrThrow(academics.programs, student.fixture.programCode);
    const section = getOrThrow(academics.sections, student.fixture.sectionCode);
    const sectionFixture = getOrThrow(
      sectionFixtures,
      student.fixture.sectionCode
    );
    const sectionCourse = getOrThrow(
      academics.sectionCourses,
      `${sectionFixture.code}:${sectionFixture.courseCode}`
    );
    const profileId = newId();
    const enrollmentId = newId();

    profileRows.push({
      email: student.fixture.email,
      firstName: student.fixture.firstName,
      id: profileId,
      lastName: student.fixture.lastName,
      middleName: student.fixture.middleName,
      programId: program.id,
      studentId: student.fixture.studentId,
      userId: student.user.id,
      yearLevel: student.fixture.yearLevel,
    });
    enrollmentRows.push({
      id: enrollmentId,
      profileId,
      sectionCourseId: sectionCourse.id,
      status: EnrollmentStatus.active,
      termId: academics.term.id,
    });
    views.push({
      enrollmentId,
      fixture: student.fixture,
      profileId,
      programId: program.id,
      section,
      sectionCourse,
      user: student.user,
    });
  }

  await db.studentProfile.createMany({ data: profileRows });
  await db.courseEnrollment.createMany({ data: enrollmentRows });

  return views;
};

export const seedRoleAssignments = async (
  db: Database,
  people: SeedPeople,
  students: StudentView[],
  employers: EmployerView[],
  academics: Academics,
  now: Date
): Promise<void> => {
  const grantedAt = addDays(now, -120);
  const rows = [
    {
      grantedAt,
      grantedBy: people.admin.id,
      id: newId(),
      role: UserRole.ADMIN,
      scopeId: null,
      scopeType: RoleScope.GLOBAL,
      userId: people.admin.id,
    },
    ...students.map((student) => ({
      grantedAt,
      grantedBy: people.admin.id,
      id: newId(),
      role: UserRole.STUDENT,
      scopeId: student.programId,
      scopeType: RoleScope.PROGRAM,
      userId: student.user.id,
    })),
    ...employers.map((employer) => ({
      grantedAt,
      grantedBy: people.admin.id,
      id: newId(),
      role: UserRole.EMPLOYER,
      scopeId: employer.company.id,
      scopeType: RoleScope.COMPANY,
      userId: employer.user.id,
    })),
    ...people.auditors.map((auditor) => ({
      grantedAt,
      grantedBy: people.admin.id,
      id: newId(),
      role: UserRole.AUDITOR,
      scopeId: academics.institutionId,
      scopeType: RoleScope.INSTITUTION,
      userId: auditor.user.id,
    })),
    ...people.advisers.map((adviser) => ({
      grantedAt,
      grantedBy: people.admin.id,
      id: newId(),
      role: UserRole.ADVISER,
      scopeId: getOrThrow(academics.sections, adviser.fixture.sectionCode).id,
      scopeType: RoleScope.SECTION,
      userId: adviser.user.id,
    })),
  ];

  await db.userRoleAssignment.createMany({ data: rows });
};
