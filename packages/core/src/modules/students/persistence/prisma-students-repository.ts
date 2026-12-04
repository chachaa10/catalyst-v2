import { randomUUID } from "node:crypto";

import type { Database } from "@catalyst-v2/db";
import {
  EnrollmentStatus,
  RoleScope,
  StudentState,
  UserRole,
  UserState,
} from "@catalyst-v2/db/generated";
import type {
  CreateDataRequestInput,
  StudentsRepository,
  StudentViewer,
} from "@core/modules/students/application/ports/students-repository";
import type {
  AccountState,
  DataRequestRow,
  DataRequestType,
  ImportSaveRow,
  NewStudentAccount,
  PlacementState,
  StudentAccountCandidate,
  StudentDetail,
  StudentOptions,
  StudentRow,
} from "@core/modules/students/domain/students";
import { databaseError } from "@core/shared/errors";
import { Effect } from "effect";

import { hashPassword } from "./password-hash";

type StudentsRepositoryContract = typeof StudentsRepository.Service;

const isDataRequestStatus = (
  value: string
): value is DataRequestRow["status"] =>
  value === "submitted" || value === "approved" || value === "rejected";

const isDataRequestType = (value: string): value is DataRequestType =>
  value === "access" || value === "correction" || value === "deletion";

const fullName = (row: {
  extensionName: string | null;
  firstName: string;
  lastName: string;
  middleName: string | null;
}) =>
  [row.firstName, row.middleName ?? "", row.lastName, row.extensionName ?? ""]
    .values()
    .map((part) => part.trim())
    .filter((part) => part.length > 0)
    .toArray()
    .join(" ");

const accountStateOf = (
  userId: string | null,
  deactivatedAt: Date | null | undefined
) => {
  if (userId === null) {
    return "none" satisfies AccountState;
  }

  return deactivatedAt
    ? ("deactivated" satisfies AccountState)
    : ("active" satisfies AccountState);
};

const placementStateOf = (status: string | undefined) => {
  if (status === "active" || status === "completed" || status === "ended") {
    return status satisfies PlacementState;
  }

  return "none" satisfies PlacementState;
};

interface StudentSource {
  email: string | null;
  enrollments: {
    sectionCourse: {
      id: string;
      practicumCourse: { code: string };
      section: { code: string };
    };
  }[];
  extensionName: string | null;
  firstName: string;
  id: string;
  lastName: string;
  middleName: string | null;
  placements: { status: string }[];
  program: { code: string };
  programId: string;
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
          section: { select: { code: true } },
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
  row: StudentSource,
  user: { deactivatedAt: Date | null; email: string } | undefined
) => {
  const [enrollment] = row.enrollments;
  const [placement] = row.placements;

  return {
    accountState: accountStateOf(row.userId, user?.deactivatedAt),
    email: row.email ?? user?.email ?? "",
    id: row.id,
    name: fullName(row),
    placementState: placementStateOf(placement?.status),
    programCode: row.program.code.toUpperCase(),
    sectionCode: enrollment?.sectionCourse.section.code ?? "Not assigned",
    sectionCourse:
      enrollment?.sectionCourse.practicumCourse.code.toUpperCase() ?? "",
    sectionCourseId: enrollment?.sectionCourse.id ?? "",
    studentId: row.studentId,
    userId: row.userId,
    yearLevel: row.yearLevel,
  } satisfies StudentRow;
};

const toDetail = (
  row: StudentSource,
  user: { deactivatedAt: Date | null; email: string } | undefined
) =>
  ({
    ...toStudent(row, user),
    extensionName: row.extensionName ?? "",
    firstName: row.firstName,
    middleName: row.middleName ?? "",
    programId: row.programId,
    surname: row.lastName,
  }) satisfies StudentDetail;

const toDataRequest = (row: {
  actionTaken: string | null;
  createdAt: Date;
  decision: string | null;
  details: string;
  id: string;
  status: string;
  type: string;
}) => {
  if (!isDataRequestStatus(row.status) || !isDataRequestType(row.type)) {
    throw new Error("The data request holds an unsupported state.");
  }

  return {
    actionTaken: row.actionTaken,
    createdAt: row.createdAt,
    decision: row.decision,
    details: row.details,
    id: row.id,
    status: row.status,
    type: row.type,
  };
};

const userIdsOf = (rows: { userId: string | null }[]) => [
  ...new Set(
    rows.flatMap((row) =>
      row.userId !== null && row.userId.length > 0 ? [row.userId] : []
    )
  ),
];

type TransactionClient = Parameters<Parameters<Database["$transaction"]>[0]>[0];

const enrollmentFor = async (
  tx: TransactionClient,
  profileId: string,
  sectionCourseId: string,
  termId: string
) => {
  await tx.courseEnrollment.updateMany({
    data: { endedAt: new Date(), status: EnrollmentStatus.withdrawn },
    where: {
      NOT: { sectionCourseId },
      profileId,
      status: EnrollmentStatus.active,
    },
  });
  await tx.courseEnrollment.upsert({
    create: {
      profileId,
      sectionCourseId,
      status: EnrollmentStatus.active,
      termId,
    },
    update: { endedAt: null, status: EnrollmentStatus.active, termId },
    where: {
      profileId_sectionCourseId: { profileId, sectionCourseId },
    },
  });
};

const profileData = (row: {
  email: string;
  extensionName: string;
  firstName: string;
  middleName: string;
  programId: string;
  studentId: string;
  surname: string;
  yearLevel: number;
}) => ({
  email: row.email.trim() === "" ? null : row.email.trim(),
  extensionName: row.extensionName.trim() || null,
  firstName: row.firstName.trim(),
  lastName: row.surname.trim(),
  middleName: row.middleName.trim() || null,
  programId: row.programId,
  state: StudentState.active,
  studentId: row.studentId,
  yearLevel: row.yearLevel,
});

const studentScopeFor = (viewer: StudentViewer) => {
  if (viewer.role === "adviser") {
    return {
      OR: [
        { placements: { some: { adviserId: viewer.userId } } },
        {
          enrollments: {
            some: {
              placementClearances: {
                some: { adviserId: viewer.userId },
              },
            },
          },
        },
      ],
    };
  }

  if (viewer.role === "student") {
    return { userId: viewer.userId };
  }

  if (
    viewer.role === "employer" &&
    viewer.companyId !== null &&
    viewer.companyId.length > 0
  ) {
    return {
      OR: [
        { placements: { some: { companyId: viewer.companyId } } },
        {
          applications: {
            some: { posting: { companyId: viewer.companyId } },
          },
        },
      ],
    };
  }

  return {};
};

export const createPrismaStudentsRepository = (db: Database) =>
  ({
    listStudents: (viewer) =>
      Effect.tryPromise({
        catch: () => databaseError("Could not read the students."),
        try: async () => {
          const rows = await db.studentProfile.findMany({
            include: studentInclude,
            orderBy: [{ lastName: "asc" }, { firstName: "asc" }],
            where: { ...studentScopeFor(viewer), state: StudentState.active },
          });

          const users = await db.user.findMany({
            select: { deactivatedAt: true, email: true, id: true },
            where: { id: { in: userIdsOf(rows) } },
          });

          const byId = new Map(users.map((user) => [user.id, user]));

          return rows.map((row) =>
            toStudent(
              row,
              row.userId !== null && row.userId.length > 0
                ? byId.get(row.userId)
                : undefined
            )
          );
        },
      }),

    getStudent: (id, viewer) =>
      Effect.tryPromise({
        catch: () => databaseError("Could not read the student."),
        try: async () => {
          const row = await db.studentProfile.findFirst({
            include: studentInclude,
            where: { ...studentScopeFor(viewer), id },
          });

          if (!row) {
            return null;
          }

          const user =
            row.userId !== null && row.userId.length > 0
              ? await db.user.findUnique({
                  select: { deactivatedAt: true, email: true },
                  where: { id: row.userId },
                })
              : null;

          return toDetail(row, user ?? undefined);
        },
      }),

    listOptions: Effect.tryPromise({
      catch: () => databaseError("Could not read the form options."),
      try: async () => {
        const [institution, programs, sectionCourses] = await Promise.all([
          db.institution.findFirst({
            orderBy: { name: "asc" },
            select: { id: true },
          }),
          db.program.findMany({
            orderBy: { code: "asc" },
            select: {
              code: true,
              id: true,
              name: true,
              ojtStartYear: true,
            },
          }),
          db.sectionCourse.findMany({
            select: {
              id: true,
              practicumCourse: { select: { code: true } },
              section: {
                select: {
                  code: true,
                  programId: true,
                  termId: true,
                  yearLevel: true,
                },
              },
            },
            where: {
              archivedAt: null,
              section: { archivedAt: null, term: { archivedAt: null } },
            },
          }),
        ]);

        return {
          institutionId: institution?.id ?? "",
          programs,
          sectionCourses: sectionCourses.map((course) => ({
            courseCode: course.practicumCourse.code.toUpperCase(),
            id: course.id,
            programId: course.section.programId,
            sectionCode: course.section.code,
            termId: course.section.termId,
            yearLevel: course.section.yearLevel,
          })),
        } satisfies StudentOptions;
      },
    }),

    findProgram: (code) =>
      Effect.tryPromise({
        catch: () => databaseError("Could not read the program."),
        try: async () =>
          await db.program.findFirst({
            select: { code: true, id: true, name: true, ojtStartYear: true },
            where: { code: { equals: code.trim(), mode: "insensitive" } },
          }),
      }),

    findSectionCourse: (input) =>
      Effect.tryPromise({
        catch: () => databaseError("Could not read the section course."),
        try: async () =>
          await db.sectionCourse
            .findFirst({
              select: {
                id: true,
                practicumCourse: { select: { code: true } },
                section: {
                  select: {
                    code: true,
                    programId: true,
                    termId: true,
                    yearLevel: true,
                  },
                },
              },
              where: {
                archivedAt: null,
                practicumCourse: {
                  code: { equals: input.courseCode, mode: "insensitive" },
                },
                section: {
                  archivedAt: null,
                  code: { equals: input.sectionCode, mode: "insensitive" },
                  programId: input.programId,
                },
              },
            })
            .then((row) =>
              row
                ? {
                    courseCode: row.practicumCourse.code.toUpperCase(),
                    id: row.id,
                    programId: row.section.programId,
                    sectionCode: row.section.code,
                    termId: row.section.termId,
                    yearLevel: row.section.yearLevel,
                  }
                : null
            ),
      }),

    findActiveStudent: (studentId) =>
      Effect.tryPromise({
        catch: () => databaseError("Could not read the student."),
        try: async () =>
          await db.studentProfile.findFirst({
            select: { id: true, userId: true },
            where: { state: StudentState.active, studentId },
          }),
      }),

    findStudentByEmail: (email) =>
      Effect.tryPromise({
        catch: () => databaseError("Could not read the student."),
        try: async () =>
          await db.studentProfile.findFirst({
            select: { id: true },
            where: { email, state: StudentState.active },
          }),
      }),

    countLivePlacements: (profileId) =>
      Effect.tryPromise({
        catch: () => databaseError("Could not read the placements."),
        try: async () =>
          await db.placement.count({ where: { profileId, status: "active" } }),
      }),

    saveStudent: (record) =>
      Effect.tryPromise({
        catch: () => databaseError("Could not save the student."),
        try: async () =>
          await db.$transaction(async (tx) => {
            const data = profileData(record);

            const profile =
              record.id !== null && record.id.length > 0
                ? await tx.studentProfile.update({
                    data,
                    where: { id: record.id },
                  })
                : await tx.studentProfile.create({ data });

            await enrollmentFor(
              tx,
              profile.id,
              record.sectionCourseId,
              record.termId
            );
            await tx.auditEvent.create({
              data: {
                action:
                  record.id !== null && record.id.length > 0
                    ? "student.update"
                    : "student.create",
                actorId: record.actorId,
                actorRole: record.actorRole,
                metadata: { studentId: record.studentId },
                outcome: "done",
                targetId: profile.id,
                targetType: "student",
              },
            });

            return { id: profile.id };
          }),
      }),

    saveImportRows: (input) =>
      Effect.tryPromise({
        catch: () => databaseError("Could not save the import rows."),
        try: async () => {
          await db.$transaction(async (tx) => {
            await Promise.all(
              input.rows.map(async (row) => {
                await saveImportRow(tx, input.actorId, input.actorRole, row);
              })
            );
          });
        },
      }),

    selectAccountCandidates: (profileIds) =>
      Effect.tryPromise({
        catch: () => databaseError("Could not read the students."),
        try: async () => {
          const rows = await db.studentProfile.findMany({
            select: {
              email: true,
              firstName: true,
              id: true,
              lastName: true,
              programId: true,
              studentId: true,
              userId: true,
            },
            where: { id: { in: profileIds }, state: StudentState.active },
          });

          return rows.map(
            (row) =>
              ({
                email: row.email,
                hasAccount: row.userId !== null,
                name: fullName({
                  extensionName: null,
                  firstName: row.firstName,
                  lastName: row.lastName,
                  middleName: null,
                }),
                profileId: row.id,
                programId: row.programId,
                studentId: row.studentId,
              }) satisfies StudentAccountCandidate
          );
        },
      }),

    createAccounts: (input) =>
      Effect.tryPromise({
        catch: () => databaseError("Could not create the accounts."),
        try: async () =>
          await db.$transaction(async (tx) => {
            const created = await Promise.all(
              input.accounts.map(
                async (account) =>
                  await createAccount(
                    tx,
                    input.actorId,
                    input.actorRole,
                    account
                  ).then((userId) => ({ profileId: account.profileId, userId }))
              )
            );

            return created;
          }),
      }),

    findProfileByUser: (userId) =>
      Effect.tryPromise({
        catch: () => databaseError("Could not read the student."),
        try: async () =>
          await db.studentProfile.findFirst({
            select: { id: true },
            where: { state: StudentState.active, userId },
          }),
      }),

    listDataRequests: (profileId) =>
      Effect.tryPromise({
        catch: () => databaseError("Could not read the requests."),
        try: async () =>
          await db.dataSubjectRequest.findMany({
            orderBy: { createdAt: "desc" },
            where: { profileId },
          }),
      }).pipe(Effect.map((rows) => rows.map((row) => toDataRequest(row)))),

    createDataRequest: (input: CreateDataRequestInput) =>
      Effect.tryPromise({
        catch: () => databaseError("Could not save the request."),
        try: async () =>
          await db.$transaction(async (tx) => {
            const row = await tx.dataSubjectRequest.create({
              data: {
                details: input.details,
                profileId: input.profileId,
                type: input.type,
              },
            });

            await tx.auditEvent.create({
              data: {
                action: "data_request.create",
                actorId: input.actorId,
                actorRole: input.actorRole,
                metadata: { type: input.type },
                outcome: "done",
                targetId: row.id,
                targetType: "data_request",
              },
            });

            return toDataRequest(row);
          }),
      }),
  }) satisfies StudentsRepositoryContract;

const saveImportRow = async (
  tx: TransactionClient,
  actorId: string,
  actorRole: string,
  row: ImportSaveRow
) => {
  const data = profileData(row);

  const profile =
    row.existingProfileId !== null && row.existingProfileId.length > 0
      ? await tx.studentProfile.update({
          data,
          where: { id: row.existingProfileId },
        })
      : await tx.studentProfile.create({ data });

  await enrollmentFor(tx, profile.id, row.sectionCourseId, row.termId);
  await tx.auditEvent.create({
    data: {
      action:
        row.existingProfileId !== null && row.existingProfileId.length > 0
          ? "student.import_update"
          : "student.import_create",
      actorId,
      actorRole,
      metadata: { line: row.line },
      outcome: "done",
      targetId: profile.id,
      targetType: "student",
    },
  });
};

const createAccount = async (
  tx: TransactionClient,
  actorId: string,
  actorRole: string,
  account: NewStudentAccount
) => {
  const userId = randomUUID();
  await tx.user.create({
    data: {
      email: account.email,
      emailVerified: true,
      id: userId,
      mustChangePassword: true,
      name: account.name,
      state: UserState.active,
    },
  });
  await tx.account.create({
    data: {
      accountId: userId,
      id: randomUUID(),
      password: await hashPassword(account.password),
      providerId: "credential",
      userId,
    },
  });
  await tx.userRoleAssignment.create({
    data: {
      grantedBy: actorId,
      role: UserRole.STUDENT,
      scopeId: account.programId,
      scopeType: RoleScope.PROGRAM,
      userId,
    },
  });
  await tx.studentProfile.update({
    data: { userId },
    where: { id: account.profileId },
  });
  await tx.auditEvent.create({
    data: {
      action: "account.created",
      actorId,
      actorRole,
      metadata: { studentId: account.studentId },
      outcome: "done",
      targetId: userId,
      targetType: "account",
    },
  });

  return userId;
};
