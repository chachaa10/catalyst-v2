import type { Database } from "@catalyst-v2/db";
import { RoleScope, UserRole, UserState } from "@catalyst-v2/db/generated";
import type { Actor } from "@core/shared/actor";
import { slugify } from "@core/shared/keys";
import type { Role, ScopeType } from "@core/shared/roles";
import { roles, scopeTypes } from "@core/shared/roles";

export interface MinimumSeed {
  readonly adminActor: Actor;
  readonly adviserActor: Actor;
  readonly auditorActor: Actor;
  readonly courseId: string;
  readonly institutionId: string;
  readonly programId: string;
  readonly sectionCourseId: string;
  readonly sectionId: string;
  readonly termId: string;
}

const unique = (prefix: string) =>
  `${prefix}-${Math.random().toString(36).slice(2, 10)}`;

const isRole = (value: string): value is Role =>
  roles.some((role) => role === value);

const isScopeType = (value: string): value is ScopeType =>
  scopeTypes.some((scopeType) => scopeType === value);

export const uniqueSlug = (prefix: string) => slugify(unique(prefix));

const createUser = async (
  db: Database,
  input: {
    email: string;
    name: string;
    role: (typeof UserRole)[keyof typeof UserRole];
    scopeId: string | null;
    scopeType: (typeof RoleScope)[keyof typeof RoleScope];
  }
) => {
  const userId = unique("user");
  await db.user.create({
    data: {
      email: input.email,
      emailVerified: true,
      id: userId,
      name: input.name,
      state: UserState.active,
    },
  });

  const assignment = await db.userRoleAssignment.create({
    data: {
      grantedBy: userId,
      role: input.role,
      scopeId: input.scopeId,
      scopeType: input.scopeType,
      userId,
    },
  });

  const role = input.role.toLowerCase();
  const scopeType = input.scopeType.toLowerCase();

  if (!isRole(role) || !isScopeType(scopeType)) {
    throw new Error(`Unknown test role or scope: ${role}, ${scopeType}`);
  }

  return {
    assignmentId: assignment.id,
    role,
    scopeId: input.scopeId,
    scopeType,
    userId,
  };
};

export const seedMinimum = async (db: Database) => {
  const institutionId = unique("institution");
  await db.institution.create({
    data: { id: institutionId, name: "Test College", timeZone: "Asia/Manila" },
  });

  const programId = unique("program");
  await db.program.create({
    data: {
      code: "BSCE",
      id: programId,
      institutionId,
      name: "BS Civil Engineering",
      ojtStartYear: 3,
    },
  });

  const courseId = unique("course");
  await db.practicumCourse.create({
    data: {
      code: "OJT",
      defaultHours: 300,
      id: courseId,
      name: "On-the-Job Training",
      programId,
    },
  });

  const termId = unique("term");
  await db.term.create({
    data: {
      code: unique("T"),
      endsAt: new Date("2026-12-20T00:00:00.000Z"),
      id: termId,
      institutionId,
      name: "First Semester",
      startsAt: new Date("2026-08-01T00:00:00.000Z"),
      state: "active",
    },
  });

  const sectionId = unique("section");
  await db.section.create({
    data: { code: "BSCE3A", id: sectionId, programId, termId, yearLevel: 3 },
  });

  const adminActor = await createUser(db, {
    email: `${unique("admin")}@test.local`,
    name: "Ada Admin",
    role: UserRole.ADMIN,
    scopeId: null,
    scopeType: RoleScope.GLOBAL,
  });

  const adviserActor = await createUser(db, {
    email: `${unique("adviser")}@test.local`,
    name: "Ada Adviser",
    role: UserRole.ADVISER,
    scopeId: sectionId,
    scopeType: RoleScope.SECTION,
  });

  const sectionCourseId = unique("section-course");
  await db.sectionCourse.create({
    data: {
      adviserId: adviserActor.userId,
      id: sectionCourseId,
      practicumCourseId: courseId,
      sectionId,
    },
  });

  const auditorActor = await createUser(db, {
    email: `${unique("auditor")}@test.local`,
    name: "Ada Auditor",
    role: UserRole.AUDITOR,
    scopeId: institutionId,
    scopeType: RoleScope.INSTITUTION,
  });

  return {
    adminActor,
    adviserActor,
    auditorActor,
    courseId,
    institutionId,
    programId,
    sectionCourseId,
    sectionId,
    termId,
  };
};
