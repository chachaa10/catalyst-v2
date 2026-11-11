import type { Database } from "@catalyst-v2/db";
import { Effect } from "effect";

import {
  conflictError,
  databaseError,
  notFoundError,
} from "../../../shared/errors";
import type { AcademicsRepositoryShape } from "../application/ports/academics-repository";
import { PRACTICUM_COURSES, PROGRAMS } from "../catalog";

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
              defaultMinutes: course.defaultMinutes,
              name: course.name,
              programId: row.id,
            },
            update: {
              defaultMinutes: course.defaultMinutes,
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
  closed: ["active"],
  planned: ["active", "closed"],
};

export const createPrismaAcademicsRepository = (
  db: Database
): AcademicsRepositoryShape => ({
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
              code: input.termCode.trim(),
              institutionId: institution.id,
            },
          });
          if (!term) {
            throw new Error("Unknown term.");
          }
          const section = await tx.section.create({
            data: {
              code: input.code.trim(),
              programId: program.id,
              termId: term.id,
            },
          });
          await tx.auditEvent.create({
            data: {
              action: "section.created",
              actorId: input.actorId,
              actorRole: "admin",
              outcome: "success",
              targetId: section.id,
              targetType: "section",
            },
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
        code: row.code,
        courseCount: row.sectionCourses.length,
        courses: row.sectionCourses.map((course) => ({
          adviserId: course.adviserId,
          courseCode: course.practicumCourse.code,
          courseName: course.practicumCourse.name,
          id: course.id,
          sectionCode: row.code,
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
          const course = await tx.practicumCourse.findFirst({
            where: {
              code: input.courseCode.trim().toUpperCase(),
              programId: section.programId,
            },
          });
          if (!course) {
            throw new Error("Unknown practicum course.");
          }
          const adviser = await tx.user.findUnique({
            where: { id: input.adviserId.trim() },
          });
          if (!adviser) {
            throw new Error("Unknown adviser.");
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
              code: input.code.trim(),
              endsAt: input.endsAt,
              institutionId: institution.id,
              name: input.name.trim(),
              startsAt: input.startsAt,
              state: toTermState(input.state),
            },
          });
          await tx.auditEvent.create({
            data: {
              action: "term.created",
              actorId: input.actorId,
              actorRole: "admin",
              outcome: "success",
              targetId: term.id,
              targetType: "term",
            },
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
          where: { state: "active" },
        }),
    }).pipe(
      Effect.map((row) =>
        row
          ? {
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
      try: () =>
        db.section.findUnique({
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
            },
            term: true,
          },
          where: { id },
        }),
    }).pipe(
      Effect.map((row) =>
        row
          ? {
              code: row.code,
              courseCount: row.sectionCourses.length,
              courses: row.sectionCourses.map((course) => ({
                adviserId: course.adviserId,
                courseCode: course.practicumCourse.code,
                courseName: course.practicumCourse.name,
                id: course.id,
                sectionCode: row.code,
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

  listSections: (filter) =>
    Effect.tryPromise({
      catch: () => databaseError("Could not list the sections."),
      try: () =>
        db.section.findMany({
          include: {
            program: true,
            sectionCourses: {
              include: { _count: { select: { enrollments: true } } },
            },
            term: true,
          },
          orderBy: { code: "asc" },
          take: 100,
          where: {
            code: filter.search
              ? { contains: filter.search, mode: "insensitive" }
              : undefined,
            program: filter.programCode
              ? { code: filter.programCode.trim().toLowerCase() }
              : undefined,
            term: filter.termCode
              ? { code: filter.termCode.trim() }
              : undefined,
          },
        }),
    }).pipe(
      Effect.map((rows) =>
        rows.map((row) => ({
          code: row.code,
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
            code: filter.search
              ? { contains: filter.search, mode: "insensitive" }
              : undefined,
            state:
              filter.state === "all"
                ? undefined
                : { equals: filter.state as "planned" | "active" | "closed" },
          },
        }),
    }).pipe(
      Effect.map((rows) =>
        rows.map((row) => ({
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

  reassignAdviser: (input) =>
    Effect.tryPromise({
      catch: (cause) => {
        if (cause instanceof Error && cause.message.includes("Unknown")) {
          return notFoundError(cause.message);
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
          const adviser = await tx.user.findUnique({
            where: { id: input.adviserId.trim() },
          });
          if (!adviser) {
            throw new Error("Unknown adviser.");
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
          await tx.auditEvent.create({
            data: {
              action: "term.state_changed",
              actorId: input.actorId,
              actorRole: input.actorRole,
              outcome: "success",
              reason: input.note || null,
              targetId: updated.id,
              targetType: "term",
            },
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
});
