import type { Database } from "@catalyst-v2/db";
import { Effect } from "effect";

import {
  conflictError,
  databaseError,
  notFoundError,
  validationError,
} from "../../../shared/errors";
import { appendAuditRow } from "../../audit/audit.public";
import type { AcademicsRepositoryShape } from "../application/ports/academics-repository";
import { PRACTICUM_COURSES, PROGRAMS } from "../catalog";
import { normalizeSectionCode, sectionYearLevel } from "../domain/academics";
import type {
  CourseRow,
  HolidayRow,
  SectionCourseDetail,
  SectionDetail,
  TermDetail,
} from "../domain/academics";
import { schoolDayKey } from "../domain/school-days";

const INSTITUTION_NAME = "La Concepcion College";

type TermStateValue = "planned" | "active" | "closed";

type DatabaseRole = "STUDENT" | "EMPLOYER" | "AUDITOR" | "ADVISER" | "ADMIN";

const toTermState = (state: string): TermStateValue => {
  if (state === "active") {
    return "active";
  }
  if (state === "closed") {
    return "closed";
  }
  return "planned";
};

const ensureInstitution = async (db: Database): Promise<{ id: string }> => {
  const existing = await db.institution.findFirst({
    where: { name: INSTITUTION_NAME },
  });
  if (existing) {
    return existing;
  }
  return db.institution.create({
    data: { name: INSTITUTION_NAME, timeZone: "Asia/Manila" },
  });
};

const ensurePrograms = async (
  db: Database,
  institutionId: string
): Promise<void> => {
  await Promise.all(
    PROGRAMS.map(async (program) => {
      const row = await db.program.upsert({
        create: {
          code: program.code,
          institutionId,
          name: program.name,
          ojtStartYear: program.ojtStartYear,
        },
        update: { name: program.name },
        where: {
          institutionId_code: { code: program.code, institutionId },
        },
      });
      const courses = PRACTICUM_COURSES.filter(
        (item) => item.programCode === program.code
      );
      await Promise.all(
        courses.map((course) =>
          db.practicumCourse.upsert({
            create: {
              code: course.code,
              defaultHours: course.defaultHours,
              name: course.name,
              programId: row.id,
            },
            update: {
              defaultHours: course.defaultHours,
              name: course.name,
            },
            where: {
              programId_code: { code: course.code, programId: row.id },
            },
          })
        )
      );
    })
  );
};

const allowedTransitions: Record<string, readonly string[]> = {
  active: ["closed"],
  closed: [],
  planned: ["active", "closed"],
};

const toCalendarDate = (date: Date): Date =>
  new Date(`${schoolDayKey(date)}T00:00:00.000Z`);

const readCourseRow = async (db: Database, id: string): Promise<CourseRow> => {
  const row = await db.practicumCourse.findUniqueOrThrow({
    include: {
      _count: {
        select: {
          sectionCourses: {
            where: { placements: { some: { status: "active" } } },
          },
        },
      },
      program: true,
    },
    where: { id },
  });
  return {
    code: row.code,
    defaultHours: row.defaultHours,
    id: row.id,
    livePlacementCount: row._count.sectionCourses,
    name: row.name,
    programCode: row.program.code,
    programName: row.program.name,
  };
};

const readHolidayRow = async (
  db: Database,
  id: string
): Promise<HolidayRow> => {
  const row = await db.holiday.findUniqueOrThrow({
    include: { term: true },
    where: { id },
  });
  return {
    date: row.date,
    id: row.id,
    name: row.name,
    termCode: row.term.code,
    termId: row.termId,
  };
};

const archivedWhere = (
  archive: string | undefined
): { not: null } | null | undefined => {
  if (archive === "all") {
    return undefined;
  }
  if (archive === "archived") {
    return { not: null };
  }
  return null;
};

const readTermDetail = async (
  db: Database,
  id: string
): Promise<TermDetail | null> => {
  const row = await db.term.findUnique({
    include: {
      sections: {
        include: {
          sectionCourses: {
            include: { _count: { select: { enrollments: true } } },
          },
        },
      },
    },
    where: { id },
  });
  if (!row) {
    return null;
  }
  return {
    archivedAt: row.archivedAt,
    code: row.code,
    courseCount: row.sections.reduce(
      (total, section) => total + section.sectionCourses.length,
      0
    ),
    createdAt: row.createdAt,
    endsAt: row.endsAt,
    id: row.id,
    name: row.name,
    sectionCount: row.sections.length,
    startsAt: row.startsAt,
    state: row.state,
    studentCount: row.sections.reduce(
      (total, section) =>
        total +
        section.sectionCourses.reduce(
          (inner, course) => inner + course._count.enrollments,
          0
        ),
      0
    ),
    updatedAt: row.updatedAt,
  };
};

const readSectionDetail = async (
  db: Database,
  id: string
): Promise<SectionDetail | null> => {
  const row = await db.section.findUnique({
    include: {
      program: true,
      sectionCourses: {
        include: {
          _count: { select: { enrollments: true } },
          enrollments: {
            include: {
              profile: {
                select: { firstName: true, lastName: true, studentId: true },
              },
            },
          },
          practicumCourse: true,
        },
        where: { archivedAt: null },
      },
      term: true,
    },
    where: { id },
  });
  if (!row) {
    return null;
  }
  const adviserIds = [
    ...new Set(row.sectionCourses.map((item) => item.adviserId)),
  ];
  const advisers =
    adviserIds.length > 0
      ? await db.user.findMany({
          select: { id: true, name: true },
          where: { id: { in: adviserIds } },
        })
      : [];
  const adviserNames = new Map(advisers.map((item) => [item.id, item.name]));
  return {
    archivedAt: row.archivedAt,
    code: normalizeSectionCode(row.code),
    courseCount: row.sectionCourses.length,
    courses: row.sectionCourses.map((course) => ({
      adviserId: course.adviserId,
      adviserName: adviserNames.get(course.adviserId) ?? course.adviserId,
      archivedAt: course.archivedAt,
      courseCode: course.practicumCourse.code,
      courseName: course.practicumCourse.name,
      id: course.id,
      sectionCode: normalizeSectionCode(row.code),
      sectionId: row.id,
      studentCount: course._count.enrollments,
    })),
    id: row.id,
    programCode: row.program.code,
    programName: row.program.name,
    studentCount: row.sectionCourses.reduce(
      (total, course) => total + course._count.enrollments,
      0
    ),
    students: row.sectionCourses.flatMap((course) =>
      course.enrollments.map((enrollment) => ({
        name: `${enrollment.profile.firstName} ${enrollment.profile.lastName}`,
        studentId: enrollment.profile.studentId,
      }))
    ),
    termCode: row.term.code,
    termId: row.termId,
  };
};

const readSectionCourseDetail = async (
  db: Database,
  id: string
): Promise<SectionCourseDetail | null> => {
  const row = await db.sectionCourse.findUnique({
    include: {
      _count: { select: { enrollments: true } },
      enrollments: {
        include: {
          profile: {
            select: { firstName: true, lastName: true, studentId: true },
          },
        },
      },
      practicumCourse: { include: { program: true } },
      section: { include: { term: true } },
    },
    where: { id },
  });
  if (!row) {
    return null;
  }
  const adviser = await db.user.findUnique({
    select: { name: true },
    where: { id: row.adviserId },
  });
  return {
    adviserId: row.adviserId,
    adviserName: adviser?.name ?? row.adviserId,
    archivedAt: row.archivedAt,
    courseCode: row.practicumCourse.code,
    courseName: row.practicumCourse.name,
    id: row.id,
    programCode: row.practicumCourse.program.code,
    sectionCode: normalizeSectionCode(row.section.code),
    sectionId: row.sectionId,
    studentCount: row._count.enrollments,
    students: row.enrollments.map((enrollment) => ({
      name: `${enrollment.profile.firstName} ${enrollment.profile.lastName}`,
      studentId: enrollment.profile.studentId,
    })),
    termCode: row.section.term.code,
  };
};

const loadTermDetail = (db: Database, id: string) =>
  Effect.tryPromise({
    catch: () => notFoundError("Term not found."),
    try: async () => {
      const row = await readTermDetail(db, id);
      if (!row) {
        throw new Error("Unknown term.");
      }
      return row;
    },
  });

const loadSectionDetail = (db: Database, id: string) =>
  Effect.tryPromise({
    catch: () => notFoundError("Section not found."),
    try: async () => {
      const row = await readSectionDetail(db, id);
      if (!row) {
        throw new Error("Unknown section.");
      }
      return row;
    },
  });

const loadSectionCourseDetail = (db: Database, id: string) =>
  Effect.tryPromise({
    catch: () => notFoundError("Section course not found."),
    try: async () => {
      const row = await readSectionCourseDetail(db, id);
      if (!row) {
        throw new Error("Unknown section course.");
      }
      return row;
    },
  });

export const createPrismaAcademicsRepository = (
  db: Database
): AcademicsRepositoryShape => ({
  addHoliday: (input) =>
    Effect.tryPromise({
      catch: (cause) => {
        if (
          cause instanceof Error &&
          cause.message.includes("Unique constraint")
        ) {
          return conflictError("The date is already a holiday.");
        }
        if (
          cause instanceof Error &&
          cause.message.includes("outside the term")
        ) {
          return validationError("The date is outside the term.");
        }
        if (cause instanceof Error && cause.message.includes("Unknown")) {
          return notFoundError(cause.message);
        }
        return databaseError("Could not add the holiday.");
      },
      try: () =>
        db.$transaction(async (tx) => {
          const term = await tx.term.findUnique({
            where: { id: input.termId },
          });
          if (!term || term.archivedAt) {
            throw new Error("Unknown term.");
          }
          const date = toCalendarDate(input.date);
          if (
            date < toCalendarDate(term.startsAt) ||
            date > toCalendarDate(term.endsAt)
          ) {
            throw new Error("The date is outside the term.");
          }
          const holiday = await tx.holiday.create({
            data: { date, name: input.name.trim(), termId: term.id },
          });
          await appendAuditRow(tx, {
            action: "holiday.add",
            actorId: input.actorId,
            actorRole: input.actorRole,
            metadata: { date: schoolDayKey(date), name: holiday.name },
            outcome: "done",
            targetId: holiday.id,
            targetType: "holiday",
          });
          return holiday.id;
        }),
    }).pipe(
      Effect.flatMap((id) => Effect.promise(() => readHolidayRow(db, id)))
    ),

  archiveSection: (input) =>
    Effect.tryPromise({
      catch: (cause) => {
        if (cause instanceof Error && cause.message.includes("Unknown")) {
          return notFoundError(cause.message);
        }
        if (
          cause instanceof Error &&
          cause.message.includes("already archived")
        ) {
          return conflictError(cause.message);
        }
        if (
          cause instanceof Error &&
          cause.message.includes("Cannot archive")
        ) {
          return conflictError(cause.message);
        }
        return databaseError("Could not archive the section.");
      },
      try: () =>
        db.$transaction(async (tx) => {
          const section = await tx.section.findUnique({
            where: { id: input.id },
          });
          if (!section) {
            throw new Error("Unknown section.");
          }
          if (section.archivedAt) {
            throw new Error("This section is already archived.");
          }
          const courses = await tx.sectionCourse.count({
            where: { archivedAt: null, sectionId: input.id },
          });
          if (courses > 0) {
            throw new Error(
              "Cannot archive a section that still has section courses."
            );
          }
          await tx.section.update({
            data: { archivedAt: new Date() },
            where: { id: input.id },
          });
          await tx.auditEvent.create({
            data: {
              action: "section.archived",
              actorId: input.actorId,
              actorRole: input.actorRole,
              outcome: "success",
              reason: input.reason,
              targetId: input.id,
              targetType: "section",
            },
          });
          return input.id;
        }),
    }).pipe(Effect.flatMap((id) => loadSectionDetail(db, id))),

  archiveSectionCourse: (input) =>
    Effect.tryPromise({
      catch: (cause) => {
        if (cause instanceof Error && cause.message.includes("Unknown")) {
          return notFoundError(cause.message);
        }
        if (
          cause instanceof Error &&
          cause.message.includes("already archived")
        ) {
          return conflictError(cause.message);
        }
        if (
          cause instanceof Error &&
          cause.message.includes("Cannot archive")
        ) {
          return conflictError(cause.message);
        }
        return databaseError("Could not archive the section course.");
      },
      try: () =>
        db.$transaction(async (tx) => {
          const course = await tx.sectionCourse.findUnique({
            where: { id: input.id },
          });
          if (!course) {
            throw new Error("Unknown section course.");
          }
          if (course.archivedAt) {
            throw new Error("This section course is already archived.");
          }
          const enrollments = await tx.courseEnrollment.count({
            where: { sectionCourseId: input.id, status: "active" },
          });
          const placements = await tx.placement.count({
            where: { sectionCourseId: input.id, status: "active" },
          });
          if (enrollments > 0 || placements > 0) {
            throw new Error(
              "Cannot archive a section course with active enrollments or placements."
            );
          }
          await tx.sectionCourse.update({
            data: { archivedAt: new Date() },
            where: { id: input.id },
          });
          await tx.auditEvent.create({
            data: {
              action: "section_course.archived",
              actorId: input.actorId,
              actorRole: input.actorRole,
              outcome: "success",
              reason: input.reason,
              targetId: input.id,
              targetType: "section_course",
            },
          });
          return input.id;
        }),
    }).pipe(Effect.flatMap((id) => loadSectionCourseDetail(db, id))),

  archiveTerm: (input) =>
    Effect.tryPromise({
      catch: (cause) => {
        if (cause instanceof Error && cause.message.includes("Unknown")) {
          return notFoundError(cause.message);
        }
        if (
          cause instanceof Error &&
          cause.message.includes("already archived")
        ) {
          return conflictError(cause.message);
        }
        if (
          cause instanceof Error &&
          cause.message.includes("Cannot archive")
        ) {
          return conflictError(cause.message);
        }
        return databaseError("Could not archive the term.");
      },
      try: () =>
        db.$transaction(async (tx) => {
          const term = await tx.term.findUnique({ where: { id: input.id } });
          if (!term) {
            throw new Error("Unknown term.");
          }
          if (term.archivedAt) {
            throw new Error("This term is already archived.");
          }
          if (term.state === "active") {
            throw new Error("Cannot archive the active term. Close it first.");
          }
          const sections = await tx.section.count({
            where: { archivedAt: null, termId: input.id },
          });
          if (sections > 0) {
            throw new Error("Cannot archive a term that still has sections.");
          }
          await tx.term.update({
            data: { archivedAt: new Date() },
            where: { id: input.id },
          });
          await tx.auditEvent.create({
            data: {
              action: "term.archived",
              actorId: input.actorId,
              actorRole: input.actorRole,
              outcome: "success",
              reason: input.reason,
              targetId: input.id,
              targetType: "term",
            },
          });
          return input.id;
        }),
    }).pipe(Effect.flatMap((id) => loadTermDetail(db, id))),

  assignSectionCourse: (input) =>
    Effect.tryPromise({
      catch: (cause) => {
        if (cause instanceof Error && cause.message.includes("Unknown")) {
          return notFoundError(cause.message);
        }
        if (
          cause instanceof Error &&
          (cause.message.includes("archived") ||
            cause.message.includes("active term") ||
            cause.message.includes("student program") ||
            cause.message.includes("student year level") ||
            cause.message.includes("active placement"))
        ) {
          return conflictError(cause.message);
        }
        return databaseError("Could not assign the section course.");
      },
      try: () =>
        db.$transaction(async (tx) => {
          const profile = await tx.studentProfile.findUnique({
            select: { id: true, programId: true, yearLevel: true },
            where: { id: input.profileId },
          });
          if (!profile) {
            throw new Error("Unknown student.");
          }

          const course = await tx.sectionCourse.findUnique({
            select: {
              archivedAt: true,
              id: true,
              practicumCourse: { select: { programId: true } },
              section: {
                select: {
                  archivedAt: true,
                  code: true,
                  programId: true,
                  termId: true,
                  term: { select: { archivedAt: true, state: true } },
                },
              },
            },
            where: { id: input.sectionCourseId },
          });
          if (!course) {
            throw new Error("Unknown section course.");
          }
          if (course.archivedAt) {
            throw new Error("This section course is archived.");
          }
          if (course.section.archivedAt) {
            throw new Error("This section is archived.");
          }
          if (course.section.term.archivedAt) {
            throw new Error("This term is archived.");
          }
          if (course.section.term.state !== "active") {
            throw new Error("Choose a section course in the active term.");
          }
          if (
            course.section.programId !== profile.programId ||
            course.practicumCourse.programId !== profile.programId
          ) {
            throw new Error("Choose a section course in the student program.");
          }
          if (sectionYearLevel(course.section.code) !== profile.yearLevel) {
            throw new Error(
              "Choose a section course for the student year level."
            );
          }

          const otherActive = await tx.courseEnrollment.findMany({
            select: { id: true, sectionCourseId: true },
            where: {
              NOT: { sectionCourseId: course.id },
              profileId: profile.id,
              status: "active",
            },
          });
          const current = await tx.courseEnrollment.findUnique({
            select: {
              id: true,
              profileId: true,
              sectionCourseId: true,
              status: true,
            },
            where: {
              profileId_sectionCourseId: {
                profileId: profile.id,
                sectionCourseId: course.id,
              },
            },
          });
          if (current?.status === "active" && otherActive.length === 0) {
            return current;
          }

          const placements = await tx.placement.count({
            where: { profileId: profile.id, status: "active" },
          });
          if (placements > 0) {
            throw new Error(
              "End the active placement before you change the section."
            );
          }

          await tx.courseEnrollment.updateMany({
            data: { status: "withdrawn" },
            where: {
              NOT: { sectionCourseId: course.id },
              profileId: profile.id,
              status: "active",
            },
          });
          const enrollment = await tx.courseEnrollment.upsert({
            create: {
              profileId: profile.id,
              sectionCourseId: course.id,
              status: "active",
              termId: course.section.termId,
            },
            update: { status: "active" },
            where: {
              profileId_sectionCourseId: {
                profileId: profile.id,
                sectionCourseId: course.id,
              },
            },
          });
          await tx.auditEvent.create({
            data: {
              action: "course_enrollment.assigned",
              actorId: input.actorId,
              actorRole: "admin",
              metadata: {
                previousSectionCourseIds: otherActive.map(
                  (row) => row.sectionCourseId
                ),
                sectionCourseId: course.id,
              },
              outcome: "success",
              targetId: profile.id,
              targetType: "student_profile",
            },
          });
          return enrollment;
        }),
    }),

  auditFor: (targetType, targetId) =>
    Effect.tryPromise({
      catch: () => databaseError("Could not read the audit trail."),
      try: () =>
        db.auditEvent.findMany({
          orderBy: { createdAt: "desc" },
          take: 20,
          where: { targetId, targetType },
        }),
    }).pipe(
      Effect.map((rows) =>
        rows.map((row) => ({
          action: row.action,
          actorId: row.actorId,
          actorRole: row.actorRole,
          createdAt: row.createdAt,
          id: row.id,
          outcome: row.outcome,
          reason: row.reason,
          targetId: row.targetId,
          targetType: row.targetType,
        }))
      )
    ),

  createSection: (input) =>
    Effect.tryPromise({
      catch: (cause) => {
        if (
          cause instanceof Error &&
          cause.message.includes("Unique constraint")
        ) {
          return conflictError("A section with this code already exists.");
        }
        if (
          cause instanceof Error &&
          cause.message.includes("program OJT year")
        ) {
          return validationError(cause.message);
        }
        return databaseError("Could not create the section.");
      },
      try: () =>
        db.$transaction(async (tx) => {
          const institution = await ensureInstitution(db);
          await ensurePrograms(db, institution.id);
          const program = await tx.program.findFirst({
            where: {
              code: input.programCode.trim().toLowerCase(),
              institutionId: institution.id,
            },
          });
          if (!program) {
            throw new Error("Unknown program.");
          }
          const term = await tx.term.findFirst({
            where: {
              archivedAt: null,
              code: input.termCode.trim(),
              institutionId: institution.id,
            },
          });
          if (!term) {
            throw new Error("Unknown term.");
          }
          const sectionCode = normalizeSectionCode(input.code);
          const yearLevel = sectionYearLevel(sectionCode);
          if (yearLevel === null) {
            throw new Error("The section code holds no year level.");
          }
          if (yearLevel !== program.ojtStartYear) {
            throw new Error(
              "The section year must match the program OJT year."
            );
          }
          const section = await tx.section.create({
            data: {
              code: sectionCode,
              programId: program.id,
              termId: term.id,
              yearLevel,
            },
          });
          await appendAuditRow(tx, {
            action: "section.create",
            actorId: input.actorId,
            actorRole: "admin",
            outcome: "done",
            targetId: section.id,
            targetType: "section",
          });
          return section.id;
        }),
    }).pipe(
      Effect.flatMap((id) =>
        Effect.tryPromise({
          catch: () => databaseError("Could not read the section."),
          try: () =>
            db.section.findUniqueOrThrow({
              include: {
                program: true,
                sectionCourses: {
                  include: { practicumCourse: true },
                },
                term: true,
              },
              where: { id },
            }),
        })
      ),
      Effect.map((row) => ({
        archivedAt: row.archivedAt,
        code: normalizeSectionCode(row.code),
        courseCount: row.sectionCourses.length,
        courses: row.sectionCourses.map((course) => ({
          adviserId: course.adviserId,
          adviserName: course.adviserId,
          archivedAt: course.archivedAt,
          courseCode: course.practicumCourse.code,
          courseName: course.practicumCourse.name,
          id: course.id,
          sectionCode: normalizeSectionCode(row.code),
          sectionId: row.id,
          studentCount: 0,
        })),
        id: row.id,
        programCode: row.program.code,
        programName: row.program.name,
        studentCount: 0,
        students: [],
        termCode: row.term.code,
        termId: row.termId,
      }))
    ),

  createSectionCourse: (input) =>
    Effect.tryPromise({
      catch: (cause) => {
        if (cause instanceof Error && cause.message.includes("Unknown")) {
          return notFoundError(cause.message);
        }
        if (
          cause instanceof Error &&
          cause.message.includes("Unique constraint")
        ) {
          return conflictError("This course is already in the section.");
        }
        if (cause instanceof Error && cause.message.includes("archived")) {
          return conflictError(cause.message);
        }
        if (cause instanceof Error && cause.message.includes("deactivated")) {
          return conflictError(cause.message);
        }
        return databaseError("Could not add the section course.");
      },
      try: () =>
        db.$transaction(async (tx) => {
          const section = await tx.section.findUnique({
            include: { program: true },
            where: { id: input.sectionId },
          });
          if (!section) {
            throw new Error("Unknown section.");
          }
          if (section.archivedAt) {
            throw new Error("This section is archived. Restore it first.");
          }
          const course = await tx.practicumCourse.findFirst({
            where: {
              code: input.courseCode.trim().toUpperCase(),
              programId: section.programId,
            },
          });
          if (!course) {
            throw new Error("Unknown practicum course.");
          }
          const adviser = await tx.user.findFirst({
            select: { deactivatedAt: true, id: true },
            where: {
              id: input.adviserId.trim(),
              roleAssignments: {
                some: { revokedAt: null, role: "ADVISER" },
              },
            },
          });
          if (!adviser || adviser.deactivatedAt) {
            throw new Error(
              "Choose an active adviser. The account is deactivated or has no adviser role."
            );
          }
          const created = await tx.sectionCourse.create({
            data: {
              adviserId: input.adviserId.trim(),
              practicumCourseId: course.id,
              sectionId: section.id,
            },
          });
          await tx.auditEvent.create({
            data: {
              action: "section_course.created",
              actorId: input.actorId,
              actorRole: "admin",
              outcome: "success",
              targetId: created.id,
              targetType: "section_course",
            },
          });
          return created.id;
        }),
    }).pipe(
      Effect.flatMap((id) =>
        Effect.tryPromise({
          catch: () => databaseError("Could not read the section course."),
          try: async () => {
            const row = await db.sectionCourse.findUniqueOrThrow({
              include: {
                practicumCourse: { include: { program: true } },
                section: { include: { term: true } },
              },
              where: { id },
            });
            const adviser = await db.user.findUnique({
              select: { name: true },
              where: { id: row.adviserId },
            });
            return {
              adviserName: adviser?.name ?? row.adviserId,
              row,
            };
          },
        })
      ),
      Effect.map((data) => ({
        adviserId: data.row.adviserId,
        adviserName: data.adviserName,
        archivedAt: data.row.archivedAt,
        courseCode: data.row.practicumCourse.code,
        courseName: data.row.practicumCourse.name,
        id: data.row.id,
        programCode: data.row.practicumCourse.program.code,
        sectionCode: data.row.section.code,
        sectionId: data.row.sectionId,
        studentCount: 0,
        students: [],
        termCode: data.row.section.term.code,
      }))
    ),

  createTerm: (input) =>
    Effect.tryPromise({
      catch: (cause) => {
        if (
          cause instanceof Error &&
          cause.message.includes("Unique constraint")
        ) {
          return conflictError("A term with this code already exists.");
        }
        if (
          cause instanceof Error &&
          cause.message.includes("Only one active term")
        ) {
          return conflictError("Only one term is active at a time.");
        }
        return databaseError("Could not create the term.");
      },
      try: () =>
        db.$transaction(async (tx) => {
          const institution = await ensureInstitution(db);
          if (input.state === "active") {
            const active = await tx.term.findFirst({
              where: { institutionId: institution.id, state: "active" },
            });
            if (active) {
              throw new Error("Only one active term is allowed.");
            }
          }
          const term = await tx.term.create({
            data: {
              code: input.code.trim().toUpperCase(),
              endsAt: input.endsAt,
              institutionId: institution.id,
              name: input.name.trim(),
              startsAt: input.startsAt,
              state: toTermState(input.state),
            },
          });
          await appendAuditRow(tx, {
            action: "term.create",
            actorId: input.actorId,
            actorRole: input.actorRole,
            outcome: "done",
            targetId: term.id,
            targetType: "term",
          });
          return term.id;
        }),
    }).pipe(
      Effect.flatMap((id) =>
        Effect.tryPromise({
          catch: () => databaseError("Could not read the term."),
          try: () =>
            db.term.findUniqueOrThrow({
              include: { sections: true },
              where: { id },
            }),
        })
      ),
      Effect.map((row) => ({
        archivedAt: row.archivedAt,
        code: row.code,
        courseCount: 0,
        createdAt: row.createdAt,
        endsAt: row.endsAt,
        id: row.id,
        name: row.name,
        sectionCount: row.sections.length,
        startsAt: row.startsAt,
        state: row.state,
        studentCount: 0,
        updatedAt: row.updatedAt,
      }))
    ),

  findActiveTerm: () =>
    Effect.tryPromise({
      catch: () => databaseError("Could not read the active term."),
      try: () =>
        db.term.findFirst({
          include: { sections: true },
          where: { archivedAt: null, state: "active" },
        }),
    }).pipe(
      Effect.map((row) =>
        row
          ? {
              archivedAt: row.archivedAt,
              code: row.code,
              courseCount: 0,
              createdAt: row.createdAt,
              endsAt: row.endsAt,
              id: row.id,
              name: row.name,
              sectionCount: row.sections.length,
              startsAt: row.startsAt,
              state: row.state,
              studentCount: 0,
              updatedAt: row.updatedAt,
            }
          : null
      )
    ),

  getSection: (id) =>
    Effect.tryPromise({
      catch: () => databaseError("Could not read the section."),
      try: async () => {
        const row = await db.section.findUnique({
          include: {
            program: true,
            sectionCourses: {
              include: {
                _count: { select: { enrollments: true } },
                enrollments: {
                  include: {
                    profile: {
                      select: {
                        firstName: true,
                        lastName: true,
                        studentId: true,
                      },
                    },
                  },
                },
                practicumCourse: true,
              },
              where: { archivedAt: null },
            },
            term: true,
          },
          where: { id },
        });
        if (!row) {
          return null;
        }
        const adviserIds = [
          ...new Set(row.sectionCourses.map((course) => course.adviserId)),
        ];
        const advisers =
          adviserIds.length === 0
            ? []
            : await db.user.findMany({
                select: { id: true, name: true },
                where: { id: { in: adviserIds } },
              });
        return {
          advisers: new Map(
            advisers.map((adviser) => [adviser.id, adviser.name])
          ),
          row,
        };
      },
    }).pipe(
      Effect.map((data) =>
        data
          ? {
              archivedAt: data.row.archivedAt,
              code: data.row.code,
              courseCount: data.row.sectionCourses.length,
              courses: data.row.sectionCourses.map((course) => ({
                adviserId: course.adviserId,
                adviserName:
                  data.advisers.get(course.adviserId) ?? course.adviserId,
                archivedAt: course.archivedAt,
                courseCode: course.practicumCourse.code,
                courseName: course.practicumCourse.name,
                id: course.id,
                sectionCode: data.row.code,
                sectionId: data.row.id,
                studentCount: course._count.enrollments,
              })),
              id: data.row.id,
              programCode: data.row.program.code,
              programName: data.row.program.name,
              studentCount: data.row.sectionCourses.reduce(
                (total, course) => total + course._count.enrollments,
                0
              ),
              students: data.row.sectionCourses.flatMap((course) =>
                course.enrollments.map((enrollment) => ({
                  name: `${enrollment.profile.firstName} ${enrollment.profile.lastName}`,
                  studentId: enrollment.profile.studentId,
                }))
              ),
              termCode: data.row.term.code,
              termId: data.row.termId,
            }
          : null
      )
    ),

  getSectionCourse: (id) =>
    Effect.tryPromise({
      catch: () => databaseError("Could not read the section course."),
      try: async () => {
        const row = await db.sectionCourse.findUnique({
          include: {
            _count: { select: { enrollments: true } },
            enrollments: {
              include: {
                profile: {
                  select: {
                    firstName: true,
                    lastName: true,
                    studentId: true,
                  },
                },
              },
            },
            practicumCourse: { include: { program: true } },
            section: { include: { term: true } },
          },
          where: { id },
        });
        if (!row) {
          return null;
        }
        const adviser = await db.user.findUnique({
          select: { name: true },
          where: { id: row.adviserId },
        });
        return {
          adviserName: adviser?.name ?? row.adviserId,
          row,
        };
      },
    }).pipe(
      Effect.map((data) =>
        data
          ? {
              adviserId: data.row.adviserId,
              adviserName: data.adviserName,
              archivedAt: data.row.archivedAt,
              courseCode: data.row.practicumCourse.code,
              courseName: data.row.practicumCourse.name,
              id: data.row.id,
              programCode: data.row.practicumCourse.program.code,
              sectionCode: data.row.section.code,
              sectionId: data.row.sectionId,
              studentCount: data.row._count.enrollments,
              students: data.row.enrollments.map((enrollment) => ({
                name: `${enrollment.profile.firstName} ${enrollment.profile.lastName}`,
                studentId: enrollment.profile.studentId,
              })),
              termCode: data.row.section.term.code,
            }
          : null
      )
    ),

  getTerm: (id) =>
    Effect.tryPromise({
      catch: () => databaseError("Could not read the term."),
      try: () =>
        db.term.findUnique({
          include: {
            sections: {
              include: {
                sectionCourses: {
                  include: { _count: { select: { enrollments: true } } },
                },
              },
            },
          },
          where: { id },
        }),
    }).pipe(
      Effect.map((row) =>
        row
          ? {
              archivedAt: row.archivedAt,
              code: row.code,
              courseCount: row.sections.reduce(
                (total, section) => total + section.sectionCourses.length,
                0
              ),
              createdAt: row.createdAt,
              endsAt: row.endsAt,
              id: row.id,
              name: row.name,
              sectionCount: row.sections.length,
              startsAt: row.startsAt,
              state: row.state,
              studentCount: row.sections.reduce(
                (total, section) =>
                  total +
                  section.sectionCourses.reduce(
                    (inner, course) => inner + course._count.enrollments,
                    0
                  ),
                0
              ),
              updatedAt: row.updatedAt,
            }
          : null
      )
    ),

  listAdvisers: () =>
    Effect.tryPromise({
      catch: () => databaseError("Could not read advisers."),
      try: async () => {
        const rows = await db.userRoleAssignment.findMany({
          select: {
            user: { select: { email: true, id: true, name: true } },
          },
          where: {
            revokedAt: null,
            role: "ADVISER" as DatabaseRole,
            user: { deactivatedAt: null },
          },
        });
        const seen = new Set<string>();
        const advisers = rows.flatMap(({ user }) => {
          if (seen.has(user.id)) {
            return [];
          }
          seen.add(user.id);
          return [user];
        });
        return advisers.toSorted((left, right) =>
          left.name.localeCompare(right.name)
        );
      },
    }),

  listCourses: () =>
    Effect.tryPromise({
      catch: () => databaseError("Could not list the courses."),
      try: () =>
        db.practicumCourse.findMany({
          include: {
            _count: {
              select: {
                sectionCourses: {
                  where: { placements: { some: { status: "active" } } },
                },
              },
            },
            program: true,
          },
          orderBy: [{ program: { code: "asc" } }, { code: "asc" }],
        }),
    }).pipe(
      Effect.map((rows) =>
        rows.map((row) => ({
          code: row.code,
          defaultHours: row.defaultHours,
          id: row.id,
          livePlacementCount: row._count.sectionCourses,
          name: row.name,
          programCode: row.program.code,
          programName: row.program.name,
        }))
      )
    ),

  listHolidays: (termId) =>
    Effect.tryPromise({
      catch: () => databaseError("Could not list the holidays."),
      try: () =>
        db.holiday.findMany({
          include: { term: true },
          orderBy: { date: "asc" },
          where: { termId },
        }),
    }).pipe(
      Effect.map((rows) =>
        rows.map((row) => ({
          date: row.date,
          id: row.id,
          name: row.name,
          termCode: row.term.code,
          termId: row.termId,
        }))
      )
    ),

  listPermissions: () =>
    Effect.tryPromise({
      catch: () => databaseError("Could not read the permissions."),
      try: () =>
        db.$transaction(async (tx) => {
          const resources = [
            "terms",
            "sections",
            "section-courses",
            "catalog",
            "permissions",
          ];
          const actions = ["read", "write"];
          await Promise.all(
            resources.flatMap((resource) =>
              actions.map((action) =>
                tx.permission.upsert({
                  create: {
                    action,
                    description: `Admin ${action} on ${resource}.`,
                    resource,
                  },
                  update: {},
                  where: { resource_action: { action, resource } },
                })
              )
            )
          );
          const permissions = await tx.permission.findMany({
            orderBy: [{ resource: "asc" }, { action: "asc" }],
          });
          await Promise.all(
            permissions.map((permission) =>
              tx.rolePermission.upsert({
                create: {
                  allowed: true,
                  permissionId: permission.id,
                  role: "ADMIN",
                },
                update: {},
                where: {
                  role_permissionId: {
                    permissionId: permission.id,
                    role: "ADMIN",
                  },
                },
              })
            )
          );
          return tx.rolePermission.findMany({
            include: { permission: true },
            orderBy: [
              { role: "asc" },
              { permission: { resource: "asc" } },
              { permission: { action: "asc" } },
            ],
          });
        }),
    }).pipe(
      Effect.map((rows) =>
        rows.map((row) => ({
          action: row.permission.action,
          allowed: row.allowed,
          resource: row.permission.resource,
          role: row.role,
        }))
      )
    ),

  listPrograms: () =>
    Effect.tryPromise({
      catch: () => databaseError("Could not list the programs."),
      try: () =>
        db.program.findMany({
          include: {
            _count: { select: { sections: true, students: true } },
          },
          orderBy: { code: "asc" },
        }),
    }).pipe(
      Effect.map((rows) =>
        rows.map((row) => ({
          code: row.code,
          id: row.id,
          name: row.name,
          ojtStartYear: row.ojtStartYear,
          sectionCount: row._count.sections,
          studentCount: row._count.students,
        }))
      )
    ),

  listSectionCourses: (filter) =>
    Effect.tryPromise({
      catch: () => databaseError("Could not list the section courses."),
      try: async () => {
        const search = filter.search.trim();
        const matchingAdvisers = search
          ? await db.user.findMany({
              select: { id: true },
              where: { name: { contains: search, mode: "insensitive" } },
            })
          : [];
        const rows = await db.sectionCourse.findMany({
          include: {
            _count: { select: { enrollments: true } },
            practicumCourse: { select: { code: true, name: true } },
            section: {
              select: {
                code: true,
                id: true,
                program: { select: { code: true } },
                term: { select: { code: true } },
              },
            },
          },
          orderBy: [
            { section: { code: "asc" } },
            { practicumCourse: { code: "asc" } },
          ],
          where: {
            OR: search
              ? [
                  {
                    section: {
                      code: { contains: search, mode: "insensitive" },
                    },
                  },
                  {
                    practicumCourse: {
                      code: { contains: search, mode: "insensitive" },
                    },
                  },
                  {
                    practicumCourse: {
                      name: { contains: search, mode: "insensitive" },
                    },
                  },
                  {
                    section: {
                      program: {
                        code: { contains: search, mode: "insensitive" },
                      },
                    },
                  },
                  {
                    section: {
                      term: {
                        code: { contains: search, mode: "insensitive" },
                      },
                    },
                  },
                  ...(matchingAdvisers.length > 0
                    ? [
                        {
                          adviserId: {
                            in: matchingAdvisers.map((adviser) => adviser.id),
                          },
                        },
                      ]
                    : []),
                ]
              : undefined,
            section: { archivedAt: null },
          },
        });
        const adviserIds = [...new Set(rows.map((row) => row.adviserId))];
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
        return rows.map((row) => ({
          adviserId: row.adviserId,
          adviserName: adviserNames.get(row.adviserId) ?? row.adviserId,
          archivedAt: row.archivedAt,
          courseCode: row.practicumCourse.code,
          courseName: row.practicumCourse.name,
          id: row.id,
          programCode: row.section.program.code,
          sectionCode: normalizeSectionCode(row.section.code),
          sectionId: row.section.id,
          studentCount: row._count.enrollments,
          termCode: row.section.term.code,
        }));
      },
    }),

  listSections: (filter) =>
    Effect.tryPromise({
      catch: () => databaseError("Could not list the sections."),
      try: () =>
        db.section.findMany({
          include: {
            program: true,
            sectionCourses: {
              include: { _count: { select: { enrollments: true } } },
              where: { archivedAt: null },
            },
            term: true,
          },
          orderBy: { code: "asc" },
          take: 100,
          where: {
            OR: filter.search.trim()
              ? [
                  {
                    code: {
                      contains: filter.search.trim(),
                      mode: "insensitive",
                    },
                  },
                  {
                    program: {
                      code: {
                        contains: filter.search.trim(),
                        mode: "insensitive",
                      },
                    },
                  },
                  {
                    program: {
                      name: {
                        contains: filter.search.trim(),
                        mode: "insensitive",
                      },
                    },
                  },
                  {
                    term: {
                      code: {
                        contains: filter.search.trim(),
                        mode: "insensitive",
                      },
                    },
                  },
                  {
                    term: {
                      name: {
                        contains: filter.search.trim(),
                        mode: "insensitive",
                      },
                    },
                  },
                ]
              : undefined,
            archivedAt: archivedWhere(filter.archive),
            program: filter.programCode
              ? {
                  code: {
                    contains: filter.programCode.trim().toLowerCase(),
                    mode: "insensitive",
                  },
                }
              : undefined,
            term: filter.termCode
              ? { code: filter.termCode.trim() }
              : undefined,
          },
        }),
    }).pipe(
      Effect.map((rows) =>
        rows.map((row) => ({
          archivedAt: row.archivedAt,
          code: normalizeSectionCode(row.code),
          courseCount: row.sectionCourses.length,
          id: row.id,
          programCode: row.program.code,
          programName: row.program.name,
          studentCount: row.sectionCourses.reduce(
            (total, course) => total + course._count.enrollments,
            0
          ),
          termCode: row.term.code,
          termId: row.termId,
        }))
      )
    ),

  listTerms: (filter) =>
    Effect.tryPromise({
      catch: () => databaseError("Could not list the terms."),
      try: () =>
        db.term.findMany({
          include: {
            sections: {
              include: {
                sectionCourses: {
                  include: { _count: { select: { enrollments: true } } },
                },
              },
            },
          },
          orderBy: { startsAt: "desc" },
          take: 100,
          where: {
            OR: filter.search.trim()
              ? [
                  {
                    code: {
                      contains: filter.search.trim(),
                      mode: "insensitive",
                    },
                  },
                  {
                    name: {
                      contains: filter.search.trim(),
                      mode: "insensitive",
                    },
                  },
                ]
              : undefined,
            archivedAt: archivedWhere(filter.archive),
            state:
              filter.state === "all"
                ? undefined
                : { equals: filter.state as "planned" | "active" | "closed" },
          },
        }),
    }).pipe(
      Effect.map((rows) =>
        rows.map((row) => ({
          archivedAt: row.archivedAt,
          code: row.code,
          courseCount: row.sections.reduce(
            (total, section) => total + section.sectionCourses.length,
            0
          ),
          endsAt: row.endsAt,
          id: row.id,
          name: row.name,
          sectionCount: row.sections.length,
          startsAt: row.startsAt,
          state: row.state,
          studentCount: row.sections.reduce(
            (total, section) =>
              total +
              section.sectionCourses.reduce(
                (inner, course) => inner + course._count.enrollments,
                0
              ),
            0
          ),
        }))
      )
    ),

  readSchoolCalendar: () =>
    Effect.tryPromise({
      catch: () => databaseError("Could not read the school calendar."),
      try: async () => {
        const [terms, holidays] = await Promise.all([
          db.term.findMany({ select: { endsAt: true, startsAt: true } }),
          db.holiday.findMany({ select: { date: true } }),
        ]);
        return {
          holidays: holidays.map((holiday) => holiday.date),
          terms: terms.map((term) => ({
            endsAt: term.endsAt,
            startsAt: term.startsAt,
          })),
        };
      },
    }),

  reassignAdviser: (input) =>
    Effect.tryPromise({
      catch: (cause) => {
        if (cause instanceof Error && cause.message.includes("Unknown")) {
          return notFoundError(cause.message);
        }
        if (cause instanceof Error && cause.message.includes("archived")) {
          return conflictError(cause.message);
        }
        if (cause instanceof Error && cause.message.includes("deactivated")) {
          return conflictError(cause.message);
        }
        return databaseError("Could not reassign the adviser.");
      },
      try: () =>
        db.$transaction(async (tx) => {
          const existing = await tx.sectionCourse.findUnique({
            where: { id: input.id },
          });
          if (!existing) {
            throw new Error("Unknown section course.");
          }
          if (existing.archivedAt) {
            throw new Error(
              "This section course is archived. Restore it first."
            );
          }
          const adviser = await tx.user.findFirst({
            select: { deactivatedAt: true, id: true },
            where: {
              id: input.adviserId.trim(),
              roleAssignments: {
                some: { revokedAt: null, role: "ADVISER" },
              },
            },
          });
          if (!adviser) {
            throw new Error("Unknown adviser.");
          }
          if (adviser.deactivatedAt) {
            throw new Error(
              "This adviser is deactivated. Restore the account first."
            );
          }
          const updated = await tx.sectionCourse.update({
            data: { adviserId: input.adviserId.trim() },
            where: { id: input.id },
          });
          await tx.auditEvent.create({
            data: {
              action: "section_course.adviser_changed",
              actorId: input.actorId,
              actorRole: "admin",
              outcome: "success",
              reason: input.reason || null,
              targetId: updated.id,
              targetType: "section_course",
            },
          });
          return updated.id;
        }),
    }).pipe(
      Effect.flatMap((id) =>
        Effect.tryPromise({
          catch: () => databaseError("Could not read the section course."),
          try: async () => {
            const row = await db.sectionCourse.findUniqueOrThrow({
              include: {
                practicumCourse: { include: { program: true } },
                section: { include: { term: true } },
              },
              where: { id },
            });
            const adviser = await db.user.findUnique({
              select: { name: true },
              where: { id: row.adviserId },
            });
            return {
              adviserName: adviser?.name ?? row.adviserId,
              row,
            };
          },
        })
      ),
      Effect.map((data) => ({
        adviserId: data.row.adviserId,
        adviserName: data.adviserName,
        archivedAt: data.row.archivedAt,
        courseCode: data.row.practicumCourse.code,
        courseName: data.row.practicumCourse.name,
        id: data.row.id,
        programCode: data.row.practicumCourse.program.code,
        sectionCode: data.row.section.code,
        sectionId: data.row.sectionId,
        studentCount: 0,
        students: [],
        termCode: data.row.section.term.code,
      }))
    ),

  removeHoliday: (input) =>
    Effect.tryPromise({
      catch: (cause) => {
        if (cause instanceof Error && cause.message.includes("Unknown")) {
          return notFoundError(cause.message);
        }
        return databaseError("Could not remove the holiday.");
      },
      try: () =>
        db.$transaction(async (tx) => {
          const holiday = await tx.holiday.findUnique({
            include: { term: true },
            where: { id: input.id },
          });
          if (!holiday) {
            throw new Error("Unknown holiday.");
          }
          await tx.holiday.delete({ where: { id: holiday.id } });
          await appendAuditRow(tx, {
            action: "holiday.remove",
            actorId: input.actorId,
            actorRole: input.actorRole,
            metadata: { date: schoolDayKey(holiday.date), name: holiday.name },
            outcome: "done",
            targetId: holiday.id,
            targetType: "holiday",
          });
          return {
            date: holiday.date,
            id: holiday.id,
            name: holiday.name,
            termCode: holiday.term.code,
            termId: holiday.termId,
          };
        }),
    }),

  restoreSection: (input) =>
    Effect.tryPromise({
      catch: (cause) => {
        if (cause instanceof Error && cause.message.includes("Unknown")) {
          return notFoundError(cause.message);
        }
        if (cause instanceof Error && cause.message.includes("not archived")) {
          return conflictError(cause.message);
        }
        return databaseError("Could not restore the section.");
      },
      try: () =>
        db.$transaction(async (tx) => {
          const section = await tx.section.findUnique({
            where: { id: input.id },
          });
          if (!section) {
            throw new Error("Unknown section.");
          }
          if (!section.archivedAt) {
            throw new Error("This section is not archived.");
          }
          const term = await tx.term.findUnique({
            select: { archivedAt: true },
            where: { id: section.termId },
          });
          if (term?.archivedAt) {
            throw new Error("Restore the term before the section.");
          }
          await tx.section.update({
            data: { archivedAt: null },
            where: { id: input.id },
          });
          await tx.auditEvent.create({
            data: {
              action: "section.restored",
              actorId: input.actorId,
              actorRole: input.actorRole,
              outcome: "success",
              reason: input.reason,
              targetId: input.id,
              targetType: "section",
            },
          });
          return input.id;
        }),
    }).pipe(Effect.flatMap((id) => loadSectionDetail(db, id))),

  restoreSectionCourse: (input) =>
    Effect.tryPromise({
      catch: (cause) => {
        if (cause instanceof Error && cause.message.includes("Unknown")) {
          return notFoundError(cause.message);
        }
        if (cause instanceof Error && cause.message.includes("not archived")) {
          return conflictError(cause.message);
        }
        return databaseError("Could not restore the section course.");
      },
      try: () =>
        db.$transaction(async (tx) => {
          const course = await tx.sectionCourse.findUnique({
            where: { id: input.id },
          });
          if (!course) {
            throw new Error("Unknown section course.");
          }
          if (!course.archivedAt) {
            throw new Error("This section course is not archived.");
          }
          const section = await tx.section.findUnique({
            select: { archivedAt: true },
            where: { id: course.sectionId },
          });
          if (section?.archivedAt) {
            throw new Error("Restore the section before the course.");
          }
          await tx.sectionCourse.update({
            data: { archivedAt: null },
            where: { id: input.id },
          });
          await tx.auditEvent.create({
            data: {
              action: "section_course.restored",
              actorId: input.actorId,
              actorRole: input.actorRole,
              outcome: "success",
              reason: input.reason,
              targetId: input.id,
              targetType: "section_course",
            },
          });
          return input.id;
        }),
    }).pipe(Effect.flatMap((id) => loadSectionCourseDetail(db, id))),

  restoreTerm: (input) =>
    Effect.tryPromise({
      catch: (cause) => {
        if (cause instanceof Error && cause.message.includes("Unknown")) {
          return notFoundError(cause.message);
        }
        if (cause instanceof Error && cause.message.includes("not archived")) {
          return conflictError(cause.message);
        }
        return databaseError("Could not restore the term.");
      },
      try: () =>
        db.$transaction(async (tx) => {
          const term = await tx.term.findUnique({ where: { id: input.id } });
          if (!term) {
            throw new Error("Unknown term.");
          }
          if (!term.archivedAt) {
            throw new Error("This term is not archived.");
          }
          await tx.term.update({
            data: { archivedAt: null },
            where: { id: input.id },
          });
          await tx.auditEvent.create({
            data: {
              action: "term.restored",
              actorId: input.actorId,
              actorRole: input.actorRole,
              outcome: "success",
              reason: input.reason,
              targetId: input.id,
              targetType: "term",
            },
          });
          return input.id;
        }),
    }).pipe(Effect.flatMap((id) => loadTermDetail(db, id))),

  savePermissions: (input) =>
    Effect.tryPromise({
      catch: (cause) => {
        if (
          cause instanceof Error &&
          cause.message.includes("last admin access")
        ) {
          return conflictError(
            "The matrix needs at least one admin access grant."
          );
        }
        return databaseError("Could not save the permissions.");
      },
      try: () =>
        db.$transaction(async (tx) => {
          await Promise.all(
            input.grants.map(async (grant) => {
              const permission = await tx.permission.upsert({
                create: {
                  action: grant.action,
                  description: `Admin ${grant.action} on ${grant.resource}.`,
                  resource: grant.resource,
                },
                update: {},
                where: {
                  resource_action: {
                    action: grant.action,
                    resource: grant.resource,
                  },
                },
              });
              await tx.rolePermission.upsert({
                create: {
                  allowed: grant.allowed,
                  permissionId: permission.id,
                  role: grant.role as DatabaseRole,
                },
                update: { allowed: grant.allowed },
                where: {
                  role_permissionId: {
                    permissionId: permission.id,
                    role: grant.role as DatabaseRole,
                  },
                },
              });
              await tx.auditEvent.create({
                data: {
                  action: "permission.changed",
                  actorId: input.actorId,
                  actorRole: "admin",
                  outcome: "success",
                  targetId: permission.id,
                  targetType: "permission",
                },
              });
            })
          );
          const adminAllowed = await tx.rolePermission.count({
            where: { allowed: true, role: "ADMIN" },
          });
          if (adminAllowed === 0) {
            throw new Error("Cannot remove the last admin access grant.");
          }
          const rows = await tx.rolePermission.findMany({
            include: { permission: true },
          });
          return rows.map((row) => ({
            action: row.permission.action,
            allowed: row.allowed,
            resource: row.permission.resource,
            role: row.role,
          }));
        }),
    }).pipe(Effect.map((rows) => rows)),

  setProgramOjtStart: (input) =>
    Effect.tryPromise({
      catch: (cause) => {
        if (cause instanceof Error && cause.message.includes("Unknown")) {
          return notFoundError(cause.message);
        }
        if (
          cause instanceof Error &&
          cause.message.includes("Select 3rd year or 4th year")
        ) {
          return validationError(cause.message);
        }
        return databaseError("Could not change the OJT start year.");
      },
      try: () =>
        db.$transaction(async (tx) => {
          const program = await tx.program.findUnique({
            where: { id: input.id },
          });
          if (!program) {
            throw new Error("Unknown program.");
          }
          if (input.ojtStartYear !== 3 && input.ojtStartYear !== 4) {
            throw new Error("Select 3rd year or 4th year.");
          }
          const updated = await tx.program.update({
            data: { ojtStartYear: input.ojtStartYear },
            where: { id: input.id },
          });
          await tx.auditEvent.create({
            data: {
              action: "program.ojt_start_changed",
              actorId: input.actorId,
              actorRole: input.actorRole,
              outcome: "success",
              targetId: input.id,
              targetType: "program",
            },
          });
          return updated.id;
        }),
    }).pipe(
      Effect.flatMap((id) =>
        Effect.tryPromise({
          catch: () => databaseError("Could not read the program."),
          try: () =>
            db.program.findUniqueOrThrow({
              include: {
                _count: { select: { sections: true, students: true } },
              },
              where: { id },
            }),
        })
      ),
      Effect.map((row) => ({
        code: row.code,
        id: row.id,
        name: row.name,
        ojtStartYear: row.ojtStartYear,
        sectionCount: row._count.sections,
        studentCount: row._count.students,
      }))
    ),

  setTermState: (input) =>
    Effect.tryPromise({
      catch: (cause) => {
        if (cause instanceof Error && cause.message.includes("Unknown")) {
          return notFoundError(cause.message);
        }
        if (
          cause instanceof Error &&
          (cause.message.includes("Only one active term") ||
            cause.message.includes("Cannot move"))
        ) {
          return conflictError(cause.message);
        }
        return databaseError("Could not change the term state.");
      },
      try: () =>
        db.$transaction(async (tx) => {
          const term = await tx.term.findUnique({ where: { id: input.id } });
          if (!term) {
            throw new Error("Unknown term.");
          }
          if (term.archivedAt) {
            throw new Error("This term is archived. Restore it first.");
          }
          const allowed = allowedTransitions[term.state] ?? [];
          if (!allowed.includes(input.state)) {
            throw new Error(
              `Cannot move a term from ${term.state} to ${input.state}.`
            );
          }
          if (input.state === "active") {
            const active = await tx.term.findFirst({
              where: { NOT: { id: input.id }, state: "active" },
            });
            if (active) {
              throw new Error(
                "Only one active term is allowed. Close the active term first."
              );
            }
          }
          const updated = await tx.term.update({
            data: { state: toTermState(input.state) },
            where: { id: input.id },
          });
          await appendAuditRow(tx, {
            action: "term.state",
            actorId: input.actorId,
            actorRole: input.actorRole,
            outcome: "done",
            reason: input.note || null,
            targetId: updated.id,
            targetType: "term",
          });
          return updated.id;
        }),
    }).pipe(
      Effect.flatMap((id) =>
        Effect.tryPromise({
          catch: () => databaseError("Could not read the term."),
          try: () =>
            db.term.findUniqueOrThrow({
              include: { sections: true },
              where: { id },
            }),
        })
      ),
      Effect.map((row) => ({
        archivedAt: row.archivedAt,
        code: row.code,
        courseCount: 0,
        createdAt: row.createdAt,
        endsAt: row.endsAt,
        id: row.id,
        name: row.name,
        sectionCount: row.sections.length,
        startsAt: row.startsAt,
        state: row.state,
        studentCount: 0,
        updatedAt: row.updatedAt,
      }))
    ),

  updateCourseHours: (input) =>
    Effect.tryPromise({
      catch: (cause) => {
        if (cause instanceof Error && cause.message.includes("Unknown")) {
          return notFoundError(cause.message);
        }
        if (cause instanceof Error && cause.message.includes("whole hours")) {
          return validationError(cause.message);
        }
        return databaseError("Could not save the OJT hours.");
      },
      try: () =>
        db.$transaction(async (tx) => {
          const course = await tx.practicumCourse.findUnique({
            where: { id: input.id },
          });
          if (!course) {
            throw new Error("Unknown course.");
          }
          if (
            !Number.isInteger(input.hours) ||
            input.hours < 1 ||
            input.hours > 1000
          ) {
            throw new Error("Enter 1 to 1000 whole hours.");
          }
          await tx.practicumCourse.update({
            data: { defaultHours: input.hours },
            where: { id: input.id },
          });
          await appendAuditRow(tx, {
            action: "course.hours",
            actorId: input.actorId,
            actorRole: input.actorRole,
            metadata: {
              defaultHours: input.hours,
              previousHours: course.defaultHours,
            },
            outcome: "done",
            targetId: input.id,
            targetType: "course",
          });
          return input.id;
        }),
    }).pipe(
      Effect.flatMap((id) => Effect.promise(() => readCourseRow(db, id)))
    ),

  updateSection: (input) =>
    Effect.tryPromise({
      catch: (cause) => {
        if (cause instanceof Error && cause.message.includes("Unknown")) {
          return notFoundError(cause.message);
        }
        if (
          cause instanceof Error &&
          cause.message.includes("already exists")
        ) {
          return conflictError(cause.message);
        }
        if (cause instanceof Error && cause.message.includes("archived")) {
          return conflictError(cause.message);
        }
        if (
          cause instanceof Error &&
          cause.message.includes("program OJT year")
        ) {
          return validationError(cause.message);
        }
        return databaseError("Could not update the section.");
      },
      try: () =>
        db.$transaction(async (tx) => {
          const section = await tx.section.findUnique({
            include: { program: true },
            where: { id: input.id },
          });
          if (!section) {
            throw new Error("Unknown section.");
          }
          if (section.archivedAt) {
            throw new Error("This section is archived. Restore it first.");
          }
          const code = normalizeSectionCode(input.code);
          if (sectionYearLevel(code) !== section.program.ojtStartYear) {
            throw new Error(
              "The section year must match the program OJT year."
            );
          }
          const duplicate = await tx.section.findFirst({
            where: {
              NOT: { id: input.id },
              code,
              termId: section.termId,
            },
          });
          if (duplicate) {
            throw new Error("A section with this code already exists.");
          }
          await tx.section.update({
            data: { code },
            where: { id: input.id },
          });
          await appendAuditRow(tx, {
            action: "section.update",
            actorId: input.actorId,
            actorRole: input.actorRole,
            outcome: "done",
            targetId: input.id,
            targetType: "section",
          });
          return input.id;
        }),
    }).pipe(Effect.flatMap((id) => loadSectionDetail(db, id))),

  updateTerm: (input) =>
    Effect.tryPromise({
      catch: (cause) => {
        if (cause instanceof Error && cause.message.includes("Unknown")) {
          return notFoundError(cause.message);
        }
        if (
          cause instanceof Error &&
          cause.message.includes("already exists")
        ) {
          return conflictError(cause.message);
        }
        if (cause instanceof Error && cause.message.includes("archived")) {
          return conflictError(cause.message);
        }
        return databaseError("Could not update the term.");
      },
      try: () =>
        db.$transaction(async (tx) => {
          const term = await tx.term.findUnique({ where: { id: input.id } });
          if (!term) {
            throw new Error("Unknown term.");
          }
          if (term.archivedAt) {
            throw new Error("This term is archived. Restore it first.");
          }
          if (input.endsAt <= input.startsAt) {
            throw new Error("The end date must be after the start date.");
          }
          const duplicate = await tx.term.findFirst({
            where: {
              NOT: { id: input.id },
              code: input.code.trim().toUpperCase(),
              institutionId: term.institutionId,
            },
          });
          if (duplicate) {
            throw new Error("A term with this code already exists.");
          }
          await tx.term.update({
            data: {
              code: input.code.trim().toUpperCase(),
              endsAt: input.endsAt,
              name: input.name.trim(),
              startsAt: input.startsAt,
            },
            where: { id: input.id },
          });
          await appendAuditRow(tx, {
            action: "term.update",
            actorId: input.actorId,
            actorRole: input.actorRole,
            outcome: "done",
            targetId: input.id,
            targetType: "term",
          });
          return input.id;
        }),
    }).pipe(Effect.flatMap((id) => loadTermDetail(db, id))),
});
