import { randomBytes, randomUUID, scrypt } from "node:crypto";
import type { ScryptOptions } from "node:crypto";
import { promisify } from "node:util";

import { generateTemporaryPassword } from "@catalyst-v2/auth/password-policy";
import { normalizeSectionCode } from "@catalyst-v2/core/academics";
import { RoleScope, UserRole } from "@catalyst-v2/db/generated";
import { Effect } from "effect";

import type {
  AccountStatus,
  AdviserRow,
  AuditorRow,
  StudentPlacementStatus,
  StudentRow,
} from "#lib/admin/people.ts";

import { ENV } from "../../env.server.ts";
import { db } from "../../services";
import { renderAccountEmail } from "../email-templates.server.ts";
import { MailError, sendMail } from "../mail.server.ts";
import { runServerEffect } from "./effect-result.server.ts";

type PersonRole = "adviser" | "auditor" | "student";

type ScryptWithOptions = (
  password: string,
  salt: string,
  keyLength: number,
  options: ScryptOptions,
  callback: (error: Error | null, derivedKey: Buffer) => void
) => void;

const scryptAsync = promisify(scrypt as ScryptWithOptions);

const KEY_LENGTH = 64;
const N = 16_384;
const P = 1;
const R = 16;
const SALT_BYTES = 16;

const hashPassword = async (password: string): Promise<string> => {
  const salt = randomBytes(SALT_BYTES).toString("hex");
  const derived = await scryptAsync(
    password.normalize("NFKC"),
    salt,
    KEY_LENGTH,
    { N, maxmem: 128 * N * R * 2, p: P, r: R }
  );
  return `${salt}:${derived.toString("hex")}`;
};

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
  enrollments: {
    sectionCourse: {
      practicumCourse: { code: string };
      section: { code: string; term: { name: string } };
    };
    sectionCourseId: string;
    status: string;
  }[];
  firstName: string;
  id: string;
  extensionName: string | null;
  lastName: string;
  middleName: string | null;
  placements: { status: string }[];
  program: { code: string };
  studentId: string;
  userId: string;
  yearLevel: number;
}

interface AdviserQueryRow {
  deactivatedAt: Date | null;
  email: string;
  id: string;
  name: string;
}

type AuditorQueryRow = AdviserQueryRow;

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
  user: { deactivatedAt: Date | null; email: string }
): StudentRow => {
  const [latestEnrollment] = student.enrollments;
  const activeEnrollment = student.enrollments.find(
    (enrollment) => enrollment.status === "active"
  );
  const enrollment = activeEnrollment ?? latestEnrollment;
  const sectionCourse = enrollment?.sectionCourse;
  const [placement] = student.placements;
  return {
    accountStatus: accountStatus(user.deactivatedAt),
    email: user.email,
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

export const listStudents = async (): Promise<StudentRow[]> => {
  const rows = await db.studentProfile.findMany({
    include: studentInclude,
    orderBy: [{ lastName: "asc" }, { firstName: "asc" }],
  });
  const users = await db.user.findMany({
    select: { deactivatedAt: true, email: true, id: true },
    where: { id: { in: rows.map((row) => row.userId) } },
  });
  const usersById = new Map(users.map((user) => [user.id, user]));
  return rows.map((row) =>
    toStudent(
      row,
      usersById.get(row.userId) ?? { deactivatedAt: null, email: "" }
    )
  );
};

export const getStudent = async (id: string): Promise<StudentRow | null> => {
  const row = await db.studentProfile.findUnique({
    include: studentInclude,
    where: { id },
  });
  if (!row) {
    return null;
  }
  const user = await db.user.findUnique({
    select: { deactivatedAt: true, email: true },
    where: { id: row.userId },
  });
  return toStudent(row, user ?? { deactivatedAt: null, email: "" });
};

const adviserSectionCourses = async (ids: string[]) => {
  if (ids.length === 0) {
    return new Map<
      string,
      { activePlacements: number; courses: string[]; studentCount: number }
    >();
  }
  const courses = await db.sectionCourse.findMany({
    include: {
      _count: { select: { enrollments: { where: { status: "active" } } } },
      practicumCourse: { select: { code: true } },
      section: { select: { code: true } },
    },
    where: { adviserId: { in: ids }, archivedAt: null },
  });
  const placements = await db.placement.groupBy({
    _count: true,
    by: ["adviserId"],
    where: { adviserId: { in: ids }, status: "active" },
  });
  const activePlacements = new Map(
    placements.map((row) => [row.adviserId, row._count])
  );
  const map = new Map<
    string,
    { activePlacements: number; courses: string[]; studentCount: number }
  >();
  for (const course of courses) {
    const current = map.get(course.adviserId) ?? {
      activePlacements: activePlacements.get(course.adviserId) ?? 0,
      courses: [],
      studentCount: 0,
    };
    current.courses.push(
      `${normalizeSectionCode(course.section.code)} ${course.practicumCourse.code.toUpperCase()}`
    );
    current.studentCount += course._count.enrollments;
    map.set(course.adviserId, current);
  }
  for (const id of ids) {
    if (!map.has(id)) {
      map.set(id, {
        activePlacements: activePlacements.get(id) ?? 0,
        courses: [],
        studentCount: 0,
      });
    }
  }
  return map;
};

const toAdviser = (
  user: AdviserQueryRow,
  extra: { activePlacements: number; courses: string[]; studentCount: number }
): AdviserRow => ({
  activePlacements: extra.activePlacements,
  email: user.email,
  fullName: user.name,
  id: user.id,
  sectionCourses: extra.courses.toSorted((a, b) => a.localeCompare(b)),
  status: accountStatus(user.deactivatedAt),
  studentCount: extra.studentCount,
});

export const listAdvisers = async (): Promise<AdviserRow[]> => {
  const users = await db.user.findMany({
    orderBy: { name: "asc" },
    select: { deactivatedAt: true, email: true, id: true, name: true },
    where: {
      roleAssignments: {
        some: { revokedAt: null, role: UserRole.ADVISER },
      },
    },
  });
  const extras = await adviserSectionCourses(users.map((user) => user.id));
  return users.map((user) =>
    toAdviser(
      user,
      extras.get(user.id) ?? {
        activePlacements: 0,
        courses: [],
        studentCount: 0,
      }
    )
  );
};

export const getAdviser = async (id: string): Promise<AdviserRow | null> => {
  const user = await db.user.findFirst({
    select: { deactivatedAt: true, email: true, id: true, name: true },
    where: {
      id,
      roleAssignments: {
        some: { revokedAt: null, role: UserRole.ADVISER },
      },
    },
  });
  if (!user) {
    return null;
  }
  const extras = await adviserSectionCourses([id]);
  return toAdviser(
    user,
    extras.get(id) ?? { activePlacements: 0, courses: [], studentCount: 0 }
  );
};

const auditorCaseCounts = async (ids: string[]) => {
  if (ids.length === 0) {
    return new Map<string, { decided: number; open: number }>();
  }
  const groups = await db.verificationCase.groupBy({
    _count: true,
    by: ["auditorId", "status"],
    where: { auditorId: { in: ids } },
  });
  const map = new Map<string, { decided: number; open: number }>();
  for (const group of groups) {
    if (!group.auditorId) {
      continue;
    }
    const current = map.get(group.auditorId) ?? { decided: 0, open: 0 };
    if (group.status === "approved" || group.status === "rejected") {
      current.decided += group._count;
    } else {
      current.open += group._count;
    }
    map.set(group.auditorId, current);
  }
  return map;
};

const toAuditor = (
  user: AuditorQueryRow,
  counts: { decided: number; open: number }
): AuditorRow => ({
  decidedCases: counts.decided,
  email: user.email,
  fullName: user.name,
  id: user.id,
  openCases: counts.open,
  status: accountStatus(user.deactivatedAt),
});

export const listAuditors = async (): Promise<AuditorRow[]> => {
  const users = await db.user.findMany({
    orderBy: { name: "asc" },
    select: { deactivatedAt: true, email: true, id: true, name: true },
    where: {
      roleAssignments: {
        some: { revokedAt: null, role: UserRole.AUDITOR },
      },
    },
  });
  const counts = await auditorCaseCounts(users.map((user) => user.id));
  return users.map((user) =>
    toAuditor(user, counts.get(user.id) ?? { decided: 0, open: 0 })
  );
};

export const getAuditor = async (id: string): Promise<AuditorRow | null> => {
  const user = await db.user.findFirst({
    select: { deactivatedAt: true, email: true, id: true, name: true },
    where: {
      id,
      roleAssignments: {
        some: { revokedAt: null, role: UserRole.AUDITOR },
      },
    },
  });
  if (!user) {
    return null;
  }
  const counts = await auditorCaseCounts([id]);
  return toAuditor(user, counts.get(id) ?? { decided: 0, open: 0 });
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

const sendAccountEmail = async (input: {
  email: string;
  name: string;
  password: string;
}): Promise<void> => {
  const loginUrl = `${ENV.BETTER_AUTH_URL.replace(/\/$/u, "")}/login`;
  const message = renderAccountEmail({
    email: input.email,
    loginUrl,
    name: input.name,
    password: input.password,
  });
  const sent = await runServerEffect(
    Effect.tryPromise({
      catch: (error) => error,
      try: () => sendMail({ ...message, to: input.email }),
    })
  );
  if (!sent.ok) {
    console.error("Account email failed", {
      error: sent.error instanceof Error ? sent.error.message : sent.error,
      retryable:
        sent.error instanceof MailError ? sent.error.retryable : undefined,
    });
    throw new Error(
      "The account was created, but the email did not send. Ask the person to use the Forgot password link on the sign-in page.",
      { cause: sent.error }
    );
  }
};

export interface CreatePersonInput {
  actorId: string;
  email: string;
  extensionName: string;
  firstName: string;
  lastName: string;
  middleName: string;
  programCode: string;
  role: PersonRole;
  sectionCourseIds: readonly string[];
  sectionId: string;
  studentId: string;
  yearLevel: number;
}

const validateCreatePerson = (
  input: CreatePersonInput,
  program: { id: string } | null,
  section: { id: string } | null,
  student: { id: string } | null,
  institution: { id: string } | null
) => {
  if (input.role === "student") {
    if (!program) {
      throw new Error("Select a valid program.");
    }
    if (student) {
      throw new Error("This student ID is already in use.");
    }
    if (!/^\d{8}$/u.test(input.studentId)) {
      throw new Error("The student ID must be exactly 8 digits.");
    }
    if (
      !Number.isInteger(input.yearLevel) ||
      (input.yearLevel !== 3 && input.yearLevel !== 4)
    ) {
      throw new Error("Select 3rd year or 4th year.");
    }
  }
  if (input.role === "adviser" && !section) {
    throw new Error("Select a valid section.");
  }
  if (!institution) {
    throw new Error("The institution is not configured.");
  }
};

export const createPerson = async (input: CreatePersonInput) => {
  const email = input.email.trim().toLowerCase();
  const existing = await db.user.findUnique({
    select: { id: true },
    where: { email },
  });
  if (existing) {
    throw new Error("An account with this email already exists.");
  }

  const name = fullNameOf(
    input.firstName,
    input.middleName,
    input.lastName,
    input.extensionName
  );

  const [institution, program, section, student] = await Promise.all([
    db.institution.findFirst({
      orderBy: { name: "asc" },
      select: { id: true },
    }),
    input.role === "student"
      ? db.program.findFirst({
          select: { id: true },
          where: { code: input.programCode },
        })
      : null,
    input.role === "adviser"
      ? db.section.findFirst({
          select: { id: true },
          where: { archivedAt: null, id: input.sectionId },
        })
      : null,
    input.role === "student"
      ? db.studentProfile.findFirst({
          select: { id: true },
          where: { state: "active", studentId: input.studentId },
        })
      : null,
  ]);

  validateCreatePerson(input, program, section, student, institution);
  if (!institution) {
    throw new Error("The institution is not configured.");
  }

  const sectionCourseIds = [
    ...new Set(
      input.sectionCourseIds
        .map((id) => id.trim())
        .filter((id) => id.length > 0)
    ),
  ];
  const sectionCourses =
    input.role === "adviser" && sectionCourseIds.length > 0
      ? await db.sectionCourse.findMany({
          select: { adviserId: true, id: true },
          where: {
            archivedAt: null,
            id: { in: sectionCourseIds },
            sectionId: input.sectionId,
          },
        })
      : [];
  if (sectionCourseIds.length !== sectionCourses.length) {
    throw new Error("Select courses that belong to the section.");
  }

  const temporaryPassword = generateTemporaryPassword();
  const passwordHash = await hashPassword(temporaryPassword);
  let role: UserRole = UserRole.AUDITOR;
  let scopeType: RoleScope = RoleScope.INSTITUTION;
  let scopeId: string | undefined = institution.id;
  if (input.role === "student") {
    role = UserRole.STUDENT;
    scopeType = RoleScope.PROGRAM;
    scopeId = program?.id;
  } else if (input.role === "adviser") {
    role = UserRole.ADVISER;
    scopeType = RoleScope.SECTION;
    scopeId = section?.id;
  }

  const userId = await db.$transaction(async (tx) => {
    const createdId = randomUUID();
    await tx.user.create({
      data: {
        email,
        emailVerified: true,
        id: createdId,
        mustChangePassword: true,
        name,
      },
    });
    await tx.account.create({
      data: {
        accountId: createdId,
        id: randomUUID(),
        password: passwordHash,
        providerId: "credential",
        userId: createdId,
      },
    });
    if (input.role === "student" && program) {
      await tx.studentProfile.create({
        data: {
          email,
          extensionName: input.extensionName.trim() || null,
          firstName: input.firstName.trim(),
          lastName: input.lastName.trim(),
          middleName: input.middleName.trim() || null,
          programId: program.id,
          studentId: input.studentId,
          userId: createdId,
          yearLevel: input.yearLevel,
        },
      });
    }
    if (scopeId) {
      await tx.userRoleAssignment.create({
        data: {
          grantedBy: input.actorId,
          role,
          scopeId,
          scopeType,
          userId: createdId,
        },
      });
    }
    if (input.role === "adviser" && sectionCourses.length > 0) {
      await Promise.all(
        sectionCourses.map((course) =>
          tx.sectionCourse.update({
            data: { adviserId: createdId },
            where: { id: course.id },
          })
        )
      );
      await tx.auditEvent.createMany({
        data: sectionCourses.map((course) => ({
          action: "section_course.adviser_changed",
          actorId: input.actorId,
          actorRole: "admin",
          metadata: {
            adviserId: createdId,
            previousAdviserId: course.adviserId,
          },
          outcome: "success",
          reason: "Assigned when the admin created the adviser.",
          targetId: course.id,
          targetType: "section_course",
        })),
      });
    }
    await tx.auditEvent.create({
      data: {
        action: "account.created",
        actorId: input.actorId,
        actorRole: "admin",
        metadata: { role: input.role },
        outcome: "success",
        targetId: createdId,
        targetType: "user",
      },
    });
    return createdId;
  });

  await sendAccountEmail({ email, name, password: temporaryPassword });

  return userId;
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
  role: PersonRole;
  yearLevel: number;
}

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
  if (input.role === "student") {
    const profile = await db.studentProfile.findUnique({
      select: { id: true, userId: true },
      where: { id: input.id },
    });
    if (!profile) {
      throw new Error("Student not found.");
    }
    const duplicate = await db.user.findFirst({
      select: { id: true },
      where: { NOT: { id: profile.userId }, email },
    });
    if (duplicate) {
      throw new Error("An account with this email already exists.");
    }
    const program = await db.program.findFirst({
      select: { id: true },
      where: { code: input.programCode },
    });
    if (!program) {
      throw new Error("Select a valid program.");
    }
    if (
      !Number.isInteger(input.yearLevel) ||
      (input.yearLevel !== 3 && input.yearLevel !== 4)
    ) {
      throw new Error("Select 3rd year or 4th year.");
    }
    await db.$transaction([
      db.user.update({ data: { email, name }, where: { id: profile.userId } }),
      db.studentProfile.update({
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
      }),
      db.userRoleAssignment.updateMany({
        data: { scopeId: program.id },
        where: {
          revokedAt: null,
          role: UserRole.STUDENT,
          userId: profile.userId,
        },
      }),
      db.auditEvent.create({
        data: {
          action: "account.updated",
          actorId: input.actorId,
          actorRole: "admin",
          outcome: "success",
          targetId: profile.userId,
          targetType: "user",
        },
      }),
    ]);
    return;
  }

  const duplicate = await db.user.findFirst({
    select: { id: true },
    where: { NOT: { id: input.id }, email },
  });
  if (duplicate) {
    throw new Error("An account with this email already exists.");
  }
  await db.$transaction([
    db.user.update({ data: { email, name }, where: { id: input.id } }),
    db.auditEvent.create({
      data: {
        action: "account.updated",
        actorId: input.actorId,
        actorRole: "admin",
        outcome: "success",
        targetId: input.id,
        targetType: "user",
      },
    }),
  ]);
};

export interface SetPersonActiveInput {
  activate: boolean;
  actorId: string;
  id: string;
  role: PersonRole;
}

export const setPersonActive = async (input: SetPersonActiveInput) => {
  if (input.actorId === input.id) {
    throw new Error("You cannot change your own account.");
  }
  const user = await db.user.findUnique({
    select: {
      deactivatedAt: true,
      id: true,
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
    user.roleAssignments.map((assignment) => assignment.role.toLowerCase())
  );
  if (!roles.has(input.role)) {
    throw new Error("Account not found.");
  }
  if (!input.activate) {
    if (roles.has("admin")) {
      const admins = await db.userRoleAssignment.count({
        where: {
          revokedAt: null,
          role: "ADMIN",
          user: { deactivatedAt: null },
        },
      });
      if (admins <= 1) {
        throw new Error("You cannot deactivate the last active admin.");
      }
    }
    if (input.role === "student") {
      const active = await db.placement.count({
        where: { profile: { userId: input.id }, status: "active" },
      });
      if (active > 0) {
        throw new Error(
          "End the active placement before you deactivate the student."
        );
      }
    }
    if (input.role === "adviser") {
      const active = await db.placement.count({
        where: { adviserId: input.id, status: "active" },
      });
      if (active > 0) {
        throw new Error(
          "Reassign active placements before you deactivate the adviser."
        );
      }
    }
    if (input.role === "auditor") {
      const open = await db.verificationCase.count({
        where: {
          auditorId: input.id,
          status: { in: ["draft", "submitted"] },
        },
      });
      if (open > 0) {
        throw new Error(
          "Decide open verification cases before you deactivate the auditor."
        );
      }
    }
  }
  await db.$transaction(async (tx) => {
    await tx.user.update({
      data: { deactivatedAt: input.activate ? null : new Date() },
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
        outcome: "success",
        targetId: input.id,
        targetType: "user",
      },
    });
  });
};
