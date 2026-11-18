import { normalizeSectionCode } from "@catalyst-v2/core/academics";
import { UserRole, UserState } from "@catalyst-v2/db/generated";

import type {
  AccountStatus,
  StudentPlacementStatus,
  StudentRow,
} from "#lib/admin/people.ts";

import { db } from "../../services";

const fullNameOf = (
  firstName: string,
  middleName: string,
  lastName: string,
  extensionName: string
) =>
  [firstName, middleName, lastName, extensionName]
    .map((part) => part.trim())
    .filter((part) => part.length > 0)
    .join(" ");

const yearLevelLabel = (yearLevel: number) => {
  let suffix = "th";
  if (yearLevel === 1) {
    suffix = "st";
  } else if (yearLevel === 2) {
    suffix = "nd";
  } else if (yearLevel === 3) {
    suffix = "rd";
  }
  return `${yearLevel}${suffix} Year`;
};

const accountStatus = (deactivatedAt: Date | null): AccountStatus =>
  deactivatedAt ? "deactivated" : "active";

const placementTone = (status: string | undefined): StudentPlacementStatus => {
  if (status === "active" || status === "completed" || status === "ended") {
    return status;
  }
  return "none";
};

interface StudentQueryRow {
  email: string | null;
  enrollments: {
    sectionCourse: {
      practicumCourse: { code: string };
      section: { code: string; term: { name: string } };
    };
    sectionCourseId: string;
    status: string;
  }[];
  extensionName: string | null;
  firstName: string;
  id: string;
  lastName: string;
  middleName: string | null;
  placements: { status: string }[];
  program: { code: string };
  studentId: string;
  userId: string | null;
  yearLevel: number;
}

const studentInclude = {
  enrollments: {
    include: {
      sectionCourse: {
        include: {
          practicumCourse: { select: { code: true } },
          section: { select: { code: true, term: { select: { name: true } } } },
        },
      },
    },
    orderBy: { createdAt: "desc" as const },
  },
  placements: {
    orderBy: { createdAt: "desc" as const },
    select: { status: true },
    take: 1,
  },
  program: { select: { code: true } },
} as const;

const toStudent = (
  student: StudentQueryRow,
  user: { deactivatedAt: Date | null; email: string } | null
): StudentRow => {
  const [latestEnrollment] = student.enrollments;
  const activeEnrollment = student.enrollments.find(
    (enrollment) => enrollment.status === "active"
  );
  const enrollment = activeEnrollment ?? latestEnrollment;
  const sectionCourse = enrollment?.sectionCourse;
  const [placement] = student.placements;
  return {
    accountStatus: accountStatus(user?.deactivatedAt ?? null),
    email: student.email ?? user?.email ?? "",
    extensionName: student.extensionName ?? "",
    firstName: student.firstName,
    fullName: fullNameOf(
      student.firstName,
      student.middleName ?? "",
      student.lastName,
      student.extensionName ?? ""
    ),
    id: student.id,
    middleName: student.middleName ?? "",
    placementStatus: placementTone(placement?.status),
    program: student.program.code.toUpperCase(),
    section: sectionCourse
      ? normalizeSectionCode(sectionCourse.section.code)
      : "Not assigned",
    sectionCourse: sectionCourse?.practicumCourse.code.toUpperCase() ?? "",
    sectionCourseId: activeEnrollment?.sectionCourseId ?? "",
    studentId: student.studentId,
    surname: student.lastName,
    term: sectionCourse?.section.term.name ?? "",
    userId: student.userId,
    yearLevel: yearLevelLabel(student.yearLevel),
    yearLevelNumber: student.yearLevel,
  };
};

/** The admin id for the audit rows. The student pages call this once. */
export const actorIdFor = async (userId: string | undefined) => {
  if (!userId) {
    throw new Error("Sign in as an admin.");
  }
  const admin = await db.userRoleAssignment.findFirst({
    select: { id: true },
    where: { revokedAt: null, role: UserRole.ADMIN, userId },
  });
  if (!admin) {
    throw new Error("Only an admin can manage accounts.");
  }
  return userId;
};

/** One student record and the account that waits for the batch action. */
export const getStudent = async (id: string): Promise<StudentRow | null> => {
  const row = await db.studentProfile.findUnique({
    include: studentInclude,
    where: { id },
  });
  if (!row) {
    return null;
  }
  const user = row.userId
    ? await db.user.findUnique({
        select: { deactivatedAt: true, email: true },
        where: { id: row.userId },
      })
    : null;
  return toStudent(row, user);
};

export const getPeopleOptions = async () => {
  const [institution, programs, sections] = await Promise.all([
    db.institution.findFirst({
      orderBy: { name: "asc" },
      select: { id: true },
    }),
    db.program.findMany({
      orderBy: { code: "asc" },
      select: { code: true, name: true },
    }),
    db.section.findMany({
      orderBy: { code: "asc" },
      select: {
        code: true,
        id: true,
        program: { select: { code: true } },
        sectionCourses: {
          orderBy: { practicumCourse: { code: "asc" } },
          select: {
            adviserId: true,
            id: true,
            practicumCourse: { select: { code: true, name: true } },
          },
          where: { archivedAt: null },
        },
        term: { select: { code: true, state: true } },
      },
      where: { archivedAt: null, term: { archivedAt: null } },
    }),
  ]);
  const adviserIds = [
    ...new Set(
      sections.flatMap((section) =>
        section.sectionCourses.map((course) => course.adviserId)
      )
    ),
  ];
  const advisers =
    adviserIds.length === 0
      ? []
      : await db.user.findMany({
          select: { id: true, name: true },
          where: { id: { in: adviserIds } },
        });
  const adviserNames = new Map(
    advisers.map((adviser) => [adviser.id, adviser.name])
  );
  return {
    institutionId: institution?.id ?? "",
    programs,
    sections: sections.map((section) => ({
      code: normalizeSectionCode(section.code),
      courses: section.sectionCourses.map((course) => ({
        adviserName: adviserNames.get(course.adviserId) ?? "Unknown adviser",
        code: course.practicumCourse.code.toUpperCase(),
        id: course.id,
        name: course.practicumCourse.name,
      })),
      id: section.id,
      program: section.program.code.toUpperCase(),
      term: section.term.code.toUpperCase(),
      termState: section.term.state,
    })),
  };
};

export interface UpdatePersonInput {
  actorId: string;
  email: string;
  extensionName: string;
  firstName: string;
  id: string;
  lastName: string;
  middleName: string;
  programCode: string;
  yearLevel: number;
}

/** Save one student record. A record with no account saves the record only. */
export const updatePerson = async (input: UpdatePersonInput) => {
  const email = input.email.trim().toLowerCase();
  const name = fullNameOf(
    input.firstName,
    input.middleName,
    input.lastName,
    input.extensionName
  );
  if (name.length === 0) {
    throw new Error("Enter a name.");
  }
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/u.test(email)) {
    throw new Error("Enter a valid email address.");
  }
  if (input.yearLevel !== 3 && input.yearLevel !== 4) {
    throw new Error("Select 3rd year or 4th year.");
  }

  const profile = await db.studentProfile.findUnique({
    select: { id: true, userId: true },
    where: { id: input.id },
  });
  if (!profile) {
    throw new Error("Student not found.");
  }
  const program = await db.program.findFirst({
    select: { id: true },
    where: { code: input.programCode },
  });
  if (!program) {
    throw new Error("Select a valid program.");
  }
  const duplicate = await db.user.findFirst({
    select: { id: true },
    where: {
      email,
      ...(profile.userId ? { NOT: { id: profile.userId } } : {}),
    },
  });
  if (duplicate) {
    throw new Error("An account with this email already exists.");
  }

  await db.$transaction(async (tx) => {
    if (profile.userId) {
      await tx.user.update({
        data: { email, name },
        where: { id: profile.userId },
      });
      await tx.userRoleAssignment.updateMany({
        data: { scopeId: program.id },
        where: {
          revokedAt: null,
          role: UserRole.STUDENT,
          userId: profile.userId,
        },
      });
    }
    await tx.studentProfile.update({
      data: {
        email,
        extensionName: input.extensionName.trim() || null,
        firstName: input.firstName.trim(),
        lastName: input.lastName.trim(),
        middleName: input.middleName.trim() || null,
        programId: program.id,
        yearLevel: input.yearLevel,
      },
      where: { id: profile.id },
    });
    await tx.auditEvent.create({
      data: {
        action: "account.updated",
        actorId: input.actorId,
        actorRole: "admin",
        outcome: "done",
        targetId: profile.userId ?? profile.id,
        targetType: profile.userId ? "user" : "student",
      },
    });
  });
};

export interface SetPersonActiveInput {
  activate: boolean;
  actorId: string;
  id: string;
}

/** Deactivate or reactivate one student account. A live placement blocks it. */
export const setPersonActive = async (input: SetPersonActiveInput) => {
  if (input.actorId === input.id) {
    throw new Error("You cannot change your own account.");
  }
  const user = await db.user.findUnique({
    select: {
      deactivatedAt: true,
      roleAssignments: {
        select: { role: true },
        where: { revokedAt: null },
      },
    },
    where: { id: input.id },
  });
  if (!user) {
    throw new Error("Account not found.");
  }
  const roles = new Set(
    user.roleAssignments.map((assignment) => assignment.role)
  );
  if (!roles.has(UserRole.STUDENT)) {
    throw new Error("Account not found.");
  }
  if (!input.activate) {
    const active = await db.placement.count({
      where: { profile: { userId: input.id }, status: "active" },
    });
    if (active > 0) {
      throw new Error(
        "End the active placement before you deactivate the student."
      );
    }
  }
  await db.$transaction(async (tx) => {
    await tx.user.update({
      data: {
        deactivatedAt: input.activate ? null : new Date(),
        state: input.activate ? UserState.active : UserState.deactivated,
      },
      where: { id: input.id },
    });
    if (!input.activate) {
      await tx.session.deleteMany({ where: { userId: input.id } });
    }
    await tx.auditEvent.create({
      data: {
        action: input.activate ? "account.reactivated" : "account.deactivated",
        actorId: input.actorId,
        actorRole: "admin",
        outcome: "done",
        targetId: input.id,
        targetType: "user",
      },
    });
  });
};
