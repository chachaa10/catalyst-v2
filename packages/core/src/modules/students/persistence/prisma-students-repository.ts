import { randomUUID } from "node:crypto";

import { Prisma } from "@catalyst-v2/db/generated";
import { appendAuditRow } from "@core/modules/audit/audit.public";
import type {
  CreateAccountCorrectionInput,
  CreateDataRequestInput,
  RemoveProfilePhotoResult,
  SaveProfilePhotoInput,
  SaveProfilePhotoResult,
  SaveStudentPersonalInput,
  SaveStudentPersonalResult,
  SaveStudentSkillsInput,
  SaveStudentSkillsResult,
  StudentsRepository,
  StudentViewer,
} from "@core/modules/students/application/ports/students-repository";
import {
  isStudentError,
  studentConflictError,
  studentDatabaseError,
  studentNotFoundError,
  studentValidationError,
} from "@core/modules/students/application/student-errors";
import type { StudentDatabaseReason } from "@core/modules/students/application/student-errors";
import type {
  AccountCorrectionRow,
  CorrectionStatus,
  ProfileChange,
  ProfileResumeLink,
  ProfileSkillOption,
  StudentProfileSnapshot,
} from "@core/modules/students/domain/profile";
import {
  correctionStatuses,
  maxProfilePhotoDefaultBytes,
  profilePhotoPath,
  profilePhotoSlugFromImage,
} from "@core/modules/students/domain/profile";
import type {
  AccountState,
  DataRequestRow,
  DataRequestType,
  ImportSaveRow,
  NewStudentAccount,
  PlacementState,
  SaveStudentRecord,
  StudentAccountCandidate,
  StudentDetail,
  StudentOptions,
  StudentRow,
} from "@core/modules/students/domain/students";
import { toBigIntId } from "@core/shared/keys";
import { decodeRow } from "@core/shared/persistence-row";
import type {
  DatabaseClient,
  TransactionService,
} from "@core/shared/transaction";
import { withActiveDatabase } from "@core/shared/transaction";
import { Effect } from "effect";

import { hashPassword } from "./password-hash.js";
import {
  accountCandidateRowSchema,
  activeStudentRowSchema,
  correctionRowSchema,
  createdCorrectionRowSchema,
  existingStudentRowSchema,
  idRowSchema,
  idSlugRowSchema,
  institutionSlugRowSchema,
  originalFilenameRowSchema,
  personalUserRowSchema,
  privacyRecordSchema,
  profilePhotoFileRowSchema,
  profileSnapshotRowSchema,
  programOptionRowSchema,
  programRefRowSchema,
  resumeFileRowSchema,
  sectionCourseOptionRowSchema,
  settingValueRowSchema,
  skillOptionRowSchema,
  skillRowSchema,
  skillsUserRowSchema,
  slugRowSchema,
  studentRecordSchema,
  userImageRowSchema,
  userImageSlugRowSchema,
} from "./students-row-schemas";

type StudentsRepositoryContract = typeof StudentsRepository.Service;

type TransactionClient = DatabaseClient;

const PLACEHOLDER_DOMAIN = "@students.invalid";

const isUniqueViolation = (cause: unknown) =>
  cause instanceof Prisma.PrismaClientKnownRequestError &&
  cause.code === "P2002";

const saveStudentError = (reason: StudentDatabaseReason) => (cause: unknown) =>
  isUniqueViolation(cause)
    ? studentConflictError("this_email_or_student_id_is_already_in_use")
    : studentDatabaseError(reason, cause);

const placeholderEmail = (studentId: string) =>
  `${studentId.trim()}${PLACEHOLDER_DOMAIN}`;

const isPlaceholderEmail = (email: string) =>
  email.endsWith(PLACEHOLDER_DOMAIN);

const publicEmail = (email: string) => (isPlaceholderEmail(email) ? "" : email);

const fullName = (row: {
  extensionName: string | null;
  givenName: string;
  middleName: string | null;
  surname: string;
}) =>
  [row.givenName, row.middleName ?? "", row.surname, row.extensionName ?? ""]
    .values()
    .map((part) => part.trim())
    .filter((part) => part.length > 0)
    .toArray()
    .join(" ");

const accountStateOf: (status: string) => AccountState = (status) => {
  if (status === "active") {
    return "active";
  }

  if (status === "deactivated" || status === "archived") {
    return "deactivated";
  }

  return "none";
};

const placementStateOf: (status: string | undefined) => PlacementState = (
  status
) => {
  if (status === "completed") {
    return "completed";
  }

  if (status === "terminated" || status === "cancelled") {
    return "ended";
  }

  if (
    status === "active" ||
    status === "inactive" ||
    status === "pending_requirements" ||
    status === "pending_deployment" ||
    status === "pending_completion_review"
  ) {
    return "active";
  }

  return "none";
};

const studentSelect = {
  enrollments: {
    orderBy: { enrolledAt: "desc" },
    select: {
      program: { select: { abbreviation: true, slug: true } },
      section: {
        select: { generatedName: true, sectionIdentifier: true, slug: true },
      },
      yearLevel: true,
    },
    take: 1,
  },
  email: true,
  extensionName: true,
  givenName: true,
  id: true,
  middleName: true,
  placementsStudent: {
    orderBy: { createdAt: "desc" },
    select: { status: true },
    take: 1,
  },
  slug: true,
  status: true,
  studentProfile: { select: { studentId: true } },
  surname: true,
} as const;

type StudentRecord = Prisma.UserGetPayload<{ select: typeof studentSelect }>;

const toStudent: (rowInput: StudentRecord) => StudentRow = (rowInput) => {
  const row = decodeRow(studentRecordSchema, rowInput);
  const [enrollment] = row.enrollments;
  const [placement] = row.placementsStudent;

  return {
    accountState: accountStateOf(row.status),
    email: publicEmail(row.email),
    id: row.slug,
    name: fullName(row),
    placementState: placementStateOf(placement?.status),
    programCode: enrollment?.program.abbreviation.toUpperCase() ?? "",
    sectionCode: enrollment?.section?.generatedName ?? "Not assigned",
    sectionCourse: "",
    sectionCourseId: enrollment?.section?.slug ?? "",
    studentId: row.studentProfile?.studentId ?? "",
    userId: String(row.id),
    yearLevel: enrollment?.yearLevel ?? 0,
  };
};

const toDetail: (rowInput: StudentRecord) => StudentDetail = (rowInput) => {
  const row = decodeRow(studentRecordSchema, rowInput);
  const [enrollment] = row.enrollments;

  return {
    ...toStudent(row),
    extensionName: row.extensionName ?? "",
    firstName: row.givenName,
    middleName: row.middleName ?? "",
    programId: enrollment?.program.slug ?? "",
    surname: row.surname,
  };
};

const studentScopeFor: (viewer: StudentViewer) => Prisma.UserWhereInput = (
  viewer
) => {
  const userId = toBigIntId(viewer.userId) ?? -1n;

  if (viewer.role === "adviser") {
    return {
      OR: [
        { placementsStudent: { some: { adviserId: userId } } },
        {
          enrollments: {
            some: {
              OR: [
                {
                  program: {
                    adviserAssignments: {
                      some: { adviserId: userId, status: "active" },
                    },
                  },
                },
                {
                  section: {
                    adviserAssignments: {
                      some: { adviserId: userId, status: "active" },
                    },
                  },
                },
              ],
            },
          },
        },
      ],
    };
  }

  if (viewer.role === "student") {
    return { id: userId };
  }

  if (
    viewer.role === "employer" &&
    viewer.companyId !== null &&
    viewer.companyId.length > 0
  ) {
    return {
      OR: [
        {
          placementsStudent: {
            some: { company: { slug: viewer.companyId } },
          },
        },
        {
          applicationsStudent: {
            some: { posting: { company: { slug: viewer.companyId } } },
          },
        },
      ],
    };
  }

  return {};
};

const baseWhere: (viewer: StudentViewer) => Prisma.UserWhereInput = (
  viewer
) => ({
  ...studentScopeFor(viewer),
  archivedAt: null,
  role: "student",
  studentProfile: { isNot: null },
});

const toProgramOption = (rowInput: {
  abbreviation: string;
  name: string;
  ojtStartYear: number;
  slug: string;
}) => {
  const row = decodeRow(programOptionRowSchema, rowInput);

  return {
    code: row.abbreviation.toUpperCase(),
    id: row.slug,
    name: row.name,
    ojtStartYear: row.ojtStartYear,
  };
};

const toSectionCourseOption = (rowInput: {
  generatedName: string;
  program: { slug: string };
  slug: string;
  term: { slug: string };
  yearLevel: number;
}) => {
  const row = decodeRow(sectionCourseOptionRowSchema, rowInput);

  return {
    courseCode: "",
    id: row.slug,
    programId: row.program.slug,
    sectionCode: row.generatedName,
    termId: row.term.slug,
    yearLevel: row.yearLevel,
  };
};

const sectionCourseFrom = (
  row: {
    generatedName: string;
    program: { slug: string };
    slug: string;
    term: { slug: string };
    yearLevel: number;
  },
  courseCode: string
) => ({
  ...toSectionCourseOption(row),
  courseCode: courseCode.trim().toUpperCase(),
});

interface EnrollmentRefs {
  institutionId: bigint | null;
  programId: bigint;
  sectionId: bigint;
  termId: bigint;
}

const resolveEnrollmentRefs = async (
  tx: TransactionClient,
  programSlug: string,
  sectionSlug: string,
  termSlug: string
) => {
  const program = await tx.program.findUnique({
    select: { id: true, institutionId: true },
    where: { slug: programSlug },
  });

  const section = await tx.section.findUnique({
    select: { id: true },
    where: { slug: sectionSlug },
  });

  const term = await tx.academicTerm.findUnique({
    select: { id: true },
    where: { slug: termSlug },
  });

  if (program === null || section === null || term === null) {
    throw new Error("Enrollment reference not found.");
  }

  const decodedProgram = decodeRow(programRefRowSchema, program);
  const decodedSection = decodeRow(idRowSchema, section);
  const decodedTerm = decodeRow(idRowSchema, term);

  return {
    institutionId: decodedProgram.institutionId,
    programId: decodedProgram.id,
    sectionId: decodedSection.id,
    termId: decodedTerm.id,
  };
};

const upsertEnrollment = async (
  tx: TransactionClient,
  userId: bigint,
  refs: EnrollmentRefs,
  yearLevel: number
) => {
  await tx.enrollment.updateMany({
    data: { endedAt: new Date(), status: "withdrawn" },
    where: {
      NOT: { termId: refs.termId },
      status: "enrolled",
      studentId: userId,
    },
  });
  await tx.enrollment.upsert({
    create: {
      programId: refs.programId,
      sectionId: refs.sectionId,
      slug: randomUUID(),
      status: "enrolled",
      studentId: userId,
      termId: refs.termId,
      yearLevel,
    },
    update: {
      endedAt: null,
      programId: refs.programId,
      sectionId: refs.sectionId,
      status: "enrolled",
      yearLevel,
    },
    where: {
      studentId_termId: { studentId: userId, termId: refs.termId },
    },
  });
};

interface StudentSaveFields {
  email: string;
  extensionName: string;
  firstName: string;
  middleName: string;
  programId: string;
  sectionCourseId: string;
  studentId: string;
  surname: string;
  termId: string;
  yearLevel: number;
}

const saveStudentRecord = async (
  tx: TransactionClient,
  input: {
    actionCreate: string;
    actionUpdate: string;
    actorId: string;
    actorRole: string;
    fields: StudentSaveFields;
    id: string | null;
    metadata: Record<string, string>;
  }
) => {
  const { fields } = input;

  const refs = await resolveEnrollmentRefs(
    tx,
    fields.programId,
    fields.sectionCourseId,
    fields.termId
  );

  const name = fullName({
    extensionName: fields.extensionName.trim() || null,
    givenName: fields.firstName.trim(),
    middleName: fields.middleName.trim() || null,
    surname: fields.surname.trim(),
  });

  const trimmedEmail = fields.email.trim();

  let userId: bigint;
  let slug: string;

  if (input.id !== null && input.id.length > 0) {
    const existing = await tx.user.findFirst({
      select: { email: true, id: true, slug: true },
      where: { archivedAt: null, role: "student", slug: input.id },
    });

    if (existing === null) {
      throw new Error("Student not found.");
    }

    const decodedExisting = decodeRow(existingStudentRowSchema, existing);
    ({ id: userId, slug } = decodedExisting);
    await tx.user.update({
      data: {
        email: trimmedEmail.length > 0 ? trimmedEmail : existing.email,
        extensionName: fields.extensionName.trim() || null,
        givenName: fields.firstName.trim(),
        institutionId: refs.institutionId,
        middleName: fields.middleName.trim() || null,
        name,
        surname: fields.surname.trim(),
      },
      where: { id: userId },
    });
    await tx.studentProfile.upsert({
      create: { studentId: fields.studentId, userId },
      update: { studentId: fields.studentId },
      where: { userId },
    });
  } else {
    const created = await tx.user.create({
      data: {
        email:
          trimmedEmail.length > 0
            ? trimmedEmail
            : placeholderEmail(fields.studentId),
        extensionName: fields.extensionName.trim() || null,
        givenName: fields.firstName.trim(),
        institutionId: refs.institutionId,
        middleName: fields.middleName.trim() || null,
        mustChangePassword: true,
        name,
        role: "student",
        slug: randomUUID(),
        status: "pending_activation",
        surname: fields.surname.trim(),
      },
      select: { id: true, slug: true },
    });

    const decodedCreated = decodeRow(idSlugRowSchema, created);
    ({ id: userId, slug } = decodedCreated);
    await tx.studentProfile.create({
      data: { studentId: fields.studentId, userId },
    });
  }

  await upsertEnrollment(tx, userId, refs, fields.yearLevel);
  await appendAuditRow(tx, {
    action:
      input.id !== null && input.id.length > 0
        ? input.actionUpdate
        : input.actionCreate,
    actorId: input.actorId,
    actorRole: input.actorRole,
    metadata: input.metadata,
    outcome: "done",
    targetId: slug,
    targetType: "user",
  });

  return slug;
};

const requestTypeToDatabase = (type: DataRequestType) => {
  if (type === "deletion") {
    return "erasure_blocking";
  }

  return type;
};

const requestTypeToDomain = (type: string) => {
  if (type === "correction") {
    return "correction";
  }

  if (type === "erasure_blocking") {
    return "deletion";
  }

  return "access";
};

const requestStatusToDomain = (status: string) => {
  if (status === "approved" || status === "fulfilled") {
    return "approved";
  }

  if (status === "rejected") {
    return "rejected";
  }

  return "submitted";
};

const privacySelect = {
  createdAt: true,
  decisionReason: true,
  description: true,
  requestType: true,
  slug: true,
  status: true,
} as const;

type PrivacyRecord = Prisma.PrivacyRequestGetPayload<{
  select: typeof privacySelect;
}>;

const toDataRequest: (rowInput: PrivacyRecord) => DataRequestRow = (
  rowInput
) => {
  const row = decodeRow(privacyRecordSchema, rowInput);

  return {
    actionTaken: row.decisionReason,
    createdAt: row.createdAt,
    decision:
      row.status === "approved" ||
      row.status === "fulfilled" ||
      row.status === "rejected"
        ? row.status
        : null,
    details: row.description,
    id: row.slug,
    status: requestStatusToDomain(row.status),
    type: requestTypeToDomain(row.requestType),
  };
};

const resolveStudentUserId = async (
  db: Pick<DatabaseClient, "user">,
  slug: string
) => {
  const user = await db.user.findFirst({
    select: { id: true },
    where: { archivedAt: null, role: "student", slug },
  });

  return user === null ? null : decodeRow(idRowSchema, user).id;
};

const createAccount = async (
  tx: TransactionClient,
  actorId: string,
  actorRole: string,
  account: NewStudentAccount
) => {
  const user = await tx.user.findFirst({
    select: { id: true, slug: true },
    where: { archivedAt: null, role: "student", slug: account.profileId },
  });

  if (user === null) {
    throw new Error("Student not found.");
  }

  const decodedUser = decodeRow(idSlugRowSchema, user);

  const password = await hashPassword(account.password);
  await tx.user.update({
    data: {
      banned: false,
      email: account.email,
      emailVerified: true,
      mustChangePassword: true,
      name: account.name,
      status: "active",
    },
    where: { id: decodedUser.id },
  });
  await tx.account.upsert({
    create: {
      accountId: String(decodedUser.id),
      password,
      providerId: "credential",
      userId: decodedUser.id,
    },
    update: { password },
    where: {
      providerId_accountId: {
        accountId: String(decodedUser.id),
        providerId: "credential",
      },
    },
  });
  await appendAuditRow(tx, {
    action: "account.created",
    actorId,
    actorRole,
    metadata: { studentId: account.studentId },
    outcome: "done",
    targetId: decodedUser.slug,
    targetType: "user",
  });

  return String(decodedUser.id);
};

const asStudentError = (cause: unknown, reason: StudentDatabaseReason) =>
  isStudentError(cause) ? cause : studentDatabaseError(reason, cause);

const dateOnlyOf = (date: Date) => date.toISOString().slice(0, 10);

const jsonTextRecord = (value: Prisma.JsonValue | null) => {
  if (value === null || typeof value !== "object" || Array.isArray(value)) {
    return null;
  }

  const entries: [string, string | null][] = [];

  for (const [key, raw] of Object.entries(value)) {
    if (raw === null) {
      entries.push([key, null]);
    } else if (typeof raw === "string") {
      entries.push([key, raw]);
    }
  }

  return entries.length === 0 ? null : Object.fromEntries(entries);
};

const statusOfCorrection = (status: string): CorrectionStatus =>
  correctionStatuses.find((candidate) => candidate === status) ?? "pending";

const toCorrectionRow = (rowInput: {
  createdAt: Date;
  previousValues: Prisma.JsonValue | null;
  proposedChanges: Prisma.JsonValue;
  reason: string;
  reviewReason: string | null;
  reviewedAt: Date | null;
  slug: string;
  status: string;
}): AccountCorrectionRow => {
  const row = decodeRow(correctionRowSchema, rowInput);

  return {
    createdAt: row.createdAt.toISOString(),
    id: row.slug,
    previousValues: jsonTextRecord(row.previousValues),
    proposedChanges: jsonTextRecord(row.proposedChanges) ?? {},
    reason: row.reason,
    reviewReason: row.reviewReason,
    reviewedAt: row.reviewedAt === null ? null : row.reviewedAt.toISOString(),
    status: statusOfCorrection(row.status),
  };
};

const toResumeLink = (fileInput: {
  createdAt: Date;
  originalFilename: string;
  sizeBytes: bigint;
  slug: string;
}): ProfileResumeLink => {
  const file = decodeRow(resumeFileRowSchema, fileInput);

  return {
    fileName: file.originalFilename,
    sizeBytes: Number(file.sizeBytes),
    slug: file.slug,
    uploadedAt: file.createdAt.toISOString(),
  };
};

const parseImageMaxBytes = (value: Prisma.JsonValue | null | undefined) => {
  if (typeof value === "number" && Number.isInteger(value) && value > 0) {
    return value;
  }

  if (typeof value === "string") {
    const parsed = Number.parseInt(value, 10);

    if (Number.isInteger(parsed) && parsed > 0) {
      return parsed;
    }
  }

  return maxProfilePhotoDefaultBytes;
};

const profileSnapshotSelect = {
  accountCorrectionRequestsTargetUser: {
    orderBy: { createdAt: "desc" },
    select: {
      createdAt: true,
      previousValues: true,
      proposedChanges: true,
      reason: true,
      reviewReason: true,
      reviewedAt: true,
      slug: true,
      status: true,
    },
  },
  address: true,
  birthday: true,
  email: true,
  enrollments: {
    orderBy: { enrolledAt: "desc" },
    select: {
      program: {
        select: {
          abbreviation: true,
          institution: { select: { name: true } },
          name: true,
          requiredHoursDefault: true,
        },
      },
      section: { select: { generatedName: true } },
      status: true,
      term: { select: { name: true, status: true } },
      yearLevel: true,
    },
    take: 1,
  },
  extensionName: true,
  gender: true,
  givenName: true,
  image: true,
  middleName: true,
  phoneNumber: true,
  placementsStudent: {
    orderBy: { createdAt: "desc" },
    select: {
      adviser: { select: { name: true } },
      company: { select: { registeredName: true } },
      requiredHoursSnapshot: true,
      status: true,
    },
    take: 1,
  },
  postalCode: true,
  slug: true,
  studentProfile: {
    select: {
      bio: true,
      preferredLocations: true,
      resumeFile: {
        select: {
          createdAt: true,
          originalFilename: true,
          sizeBytes: true,
          slug: true,
        },
      },
      studentId: true,
    },
  },
  studentSkills: {
    select: { skill: { select: { archivedAt: true, name: true, slug: true } } },
  },
  surname: true,
} as const;

type ProfileSnapshotRecord = Prisma.UserGetPayload<{
  select: typeof profileSnapshotSelect;
}>;

const snapshotOf = (
  userInput: ProfileSnapshotRecord,
  catalog: ProfileSkillOption[]
): StudentProfileSnapshot | null => {
  const user = decodeRow(profileSnapshotRowSchema, userInput);

  if (user.studentProfile === null) {
    return null;
  }

  const [enrollment] = user.enrollments;
  const [placement] = user.placementsStudent;

  const skills = user.studentSkills
    .filter((row) => row.skill.archivedAt === null)
    .map((row) => ({ name: row.skill.name, slug: row.skill.slug }))
    .toSorted((left, right) => left.name.localeCompare(right.name));

  return {
    account: {
      address: user.address,
      birthday: user.birthday === null ? null : dateOnlyOf(user.birthday),
      email: user.email,
      extensionName: user.extensionName,
      gender: user.gender,
      givenName: user.givenName,
      image: user.image,
      middleName: user.middleName,
      phoneNumber: user.phoneNumber,
      postalCode: user.postalCode,
      surname: user.surname,
      userId: user.slug,
    },
    catalog,
    corrections: user.accountCorrectionRequestsTargetUser.map(toCorrectionRow),
    enrollment:
      enrollment === undefined
        ? null
        : {
            institutionName: enrollment.program.institution.name,
            programAbbreviation: enrollment.program.abbreviation,
            programName: enrollment.program.name,
            requiredHoursDefault: enrollment.program.requiredHoursDefault,
            sectionName: enrollment.section?.generatedName ?? "Not assigned",
            status: enrollment.status,
            termName: enrollment.term.name,
            termStatus: enrollment.term.status,
            yearLevel: enrollment.yearLevel,
          },
    placement:
      placement === undefined
        ? null
        : {
            adviserName: placement.adviser?.name ?? null,
            companyName: placement.company.registeredName,
            requiredHoursSnapshot: placement.requiredHoursSnapshot,
            status: placement.status,
          },
    profile: {
      bio: user.studentProfile.bio,
      preferredLocations: user.studentProfile.preferredLocations,
      resume:
        user.studentProfile.resumeFile === null
          ? null
          : toResumeLink(user.studentProfile.resumeFile),
      studentId: user.studentProfile.studentId,
    },
    skills,
  };
};

const createStudentsRepositoryFor = (db: DatabaseClient) =>
  ({
    listStudents: (viewer) =>
      Effect.tryPromise({
        catch: () => studentDatabaseError("could_not_read_the_students"),
        try: async () => {
          const rows = await db.user.findMany({
            orderBy: [{ surname: "asc" }, { givenName: "asc" }],
            select: studentSelect,
            where: baseWhere(viewer),
          });

          return rows.map(toStudent);
        },
      }),

    getStudent: (id, viewer) =>
      Effect.tryPromise({
        catch: () => studentDatabaseError("could_not_read_the_student"),
        try: async () => {
          const row = await db.user.findFirst({
            select: studentSelect,
            where: { ...baseWhere(viewer), slug: id },
          });

          return row === null ? null : toDetail(row);
        },
      }),

    listOptions: Effect.tryPromise({
      catch: () => studentDatabaseError("could_not_read_the_form_options"),
      try: async () => {
        const [institutionRow, programRows, sectionRows] = await Promise.all([
          db.institution.findFirst({
            orderBy: { name: "asc" },
            select: { slug: true },
            where: { archivedAt: null },
          }),
          db.program.findMany({
            orderBy: { abbreviation: "asc" },
            select: {
              abbreviation: true,
              name: true,
              ojtStartYear: true,
              slug: true,
            },
            where: { archivedAt: null },
          }),
          db.section.findMany({
            select: {
              generatedName: true,
              program: { select: { slug: true } },
              slug: true,
              term: { select: { slug: true } },
              yearLevel: true,
            },
            where: {
              archivedAt: null,
              status: "active",
              term: { archivedAt: null },
            },
          }),
        ]);

        return {
          institutionId:
            institutionRow === null
              ? ""
              : decodeRow(institutionSlugRowSchema, institutionRow).slug,
          programs: programRows.map(toProgramOption),
          sectionCourses: sectionRows.map(toSectionCourseOption),
        } satisfies StudentOptions;
      },
    }),

    findProgram: (code) =>
      Effect.tryPromise({
        catch: () => studentDatabaseError("could_not_read_the_program"),
        try: async () => {
          const row = await db.program.findFirst({
            select: {
              abbreviation: true,
              name: true,
              ojtStartYear: true,
              slug: true,
            },
            where: {
              OR: [
                {
                  abbreviation: {
                    equals: code.trim(),
                    mode: "insensitive",
                  },
                },
                { slug: code.trim() },
              ],
              archivedAt: null,
            },
          });

          return row === null ? null : toProgramOption(row);
        },
      }),

    findSectionCourse: (input) =>
      Effect.tryPromise({
        catch: () => studentDatabaseError("could_not_read_the_section_course"),
        try: async () => {
          const row = await db.section.findFirst({
            select: {
              generatedName: true,
              program: { select: { slug: true } },
              slug: true,
              term: { select: { slug: true } },
              yearLevel: true,
            },
            where: {
              OR: [
                {
                  generatedName: {
                    equals: input.sectionCode.trim(),
                    mode: "insensitive",
                  },
                },
                {
                  sectionIdentifier: {
                    equals: input.sectionCode.trim(),
                    mode: "insensitive",
                  },
                },
              ],
              archivedAt: null,
              program: { slug: input.programId },
              status: "active",
              term: { archivedAt: null },
            },
          });

          return row === null ? null : sectionCourseFrom(row, input.courseCode);
        },
      }),

    findActiveStudent: (studentId) =>
      Effect.tryPromise({
        catch: () => studentDatabaseError("could_not_read_the_student"),
        try: async () => {
          const row = await db.studentProfile.findFirst({
            select: {
              user: { select: { id: true, slug: true } },
            },
            where: {
              studentId,
              user: { archivedAt: null, role: "student" },
            },
          });

          if (row === null) {
            return null;
          }

          const decoded = decodeRow(activeStudentRowSchema, row);

          return { id: decoded.user.slug, userId: String(decoded.user.id) };
        },
      }),

    findStudentByEmail: (email) =>
      Effect.tryPromise({
        catch: () => studentDatabaseError("could_not_read_the_student"),
        try: async () => {
          const row = await db.user.findFirst({
            select: { slug: true },
            where: {
              email: { equals: email, mode: "insensitive" },
            },
          });

          return row === null
            ? null
            : { id: decodeRow(slugRowSchema, row).slug };
        },
      }),

    countLivePlacements: (profileId) =>
      Effect.tryPromise({
        catch: () => studentDatabaseError("could_not_read_the_placements"),
        try: async () => {
          const userId = await resolveStudentUserId(db, profileId);

          if (userId === null) {
            return 0;
          }

          return await db.placement.count({
            where: {
              status: {
                in: [
                  "pending_requirements",
                  "pending_deployment",
                  "active",
                  "inactive",
                  "pending_completion_review",
                ],
              },
              studentId: userId,
            },
          });
        },
      }),

    saveStudent: (record: SaveStudentRecord) =>
      Effect.tryPromise({
        catch: saveStudentError("could_not_save_the_student"),
        try: async () => {
          const id = await saveStudentRecord(db, {
            actionCreate: "student.create",
            actionUpdate: "student.update",
            actorId: record.actorId,
            actorRole: record.actorRole,
            fields: record,
            id: record.id,
            metadata: { studentId: record.studentId },
          });

          return { id };
        },
      }),

    saveImportRows: (input) =>
      Effect.tryPromise({
        catch: saveStudentError("could_not_save_the_import_rows"),
        try: async () => {
          await Promise.all(
            input.rows.map(async (row) => {
              await saveImportRow(db, input.actorId, input.actorRole, row);
            })
          );
        },
      }),

    selectAccountCandidates: (profileIds) =>
      Effect.tryPromise({
        catch: () => studentDatabaseError("could_not_read_the_students"),
        try: async () => {
          const rows = await db.user.findMany({
            select: {
              accounts: { select: { id: true }, take: 1 },
              email: true,
              enrollments: {
                orderBy: { enrolledAt: "desc" },
                select: { program: { select: { slug: true } } },
                take: 1,
              },
              extensionName: true,
              givenName: true,
              middleName: true,
              slug: true,
              studentProfile: { select: { studentId: true } },
              surname: true,
            },
            where: {
              archivedAt: null,
              role: "student",
              slug: { in: profileIds },
              studentProfile: { isNot: null },
            },
          });

          return rows.map((rowInput) => {
            const row = decodeRow(accountCandidateRowSchema, rowInput);

            return {
              email: isPlaceholderEmail(row.email) ? null : row.email,
              hasAccount: row.accounts.length > 0,
              name: fullName(row),
              profileId: row.slug,
              programId: row.enrollments[0]?.program.slug ?? "",
              studentId: row.studentProfile?.studentId ?? "",
            } satisfies StudentAccountCandidate;
          });
        },
      }),

    createAccounts: (input) =>
      Effect.tryPromise({
        catch: () => studentDatabaseError("could_not_create_the_accounts"),
        try: async () =>
          await Promise.all(
            input.accounts.map(async (account) => ({
              profileId: account.profileId,
              userId: await createAccount(
                db,
                input.actorId,
                input.actorRole,
                account
              ),
            }))
          ),
      }),

    findProfileByUser: (userId) =>
      Effect.tryPromise({
        catch: () => studentDatabaseError("could_not_read_the_student"),
        try: async () => {
          const numericId = toBigIntId(userId);

          if (numericId === null) {
            return null;
          }

          const row = await db.user.findFirst({
            select: { slug: true },
            where: {
              archivedAt: null,
              id: numericId,
              role: "student",
              studentProfile: { isNot: null },
            },
          });

          return row === null
            ? null
            : { id: decodeRow(slugRowSchema, row).slug };
        },
      }),

    listDataRequests: (profileId) =>
      Effect.tryPromise({
        catch: () => studentDatabaseError("could_not_read_the_requests"),
        try: async () => {
          const requesterId = await resolveStudentUserId(db, profileId);

          if (requesterId === null) {
            return [];
          }

          const rows = await db.privacyRequest.findMany({
            orderBy: { createdAt: "desc" },
            select: privacySelect,
            where: { requesterId },
          });

          return rows.map(toDataRequest);
        },
      }),

    createDataRequest: (input: CreateDataRequestInput) =>
      Effect.tryPromise({
        catch: (cause) => asStudentError(cause, "could_not_save_the_request"),
        try: async () => {
          const requesterId = await resolveStudentUserId(db, input.profileId);

          if (requesterId === null) {
            throw studentNotFoundError("student_record_not_found");
          }

          const row = await db.privacyRequest.create({
            data: {
              description: input.details,
              requestType: requestTypeToDatabase(input.type),
              slug: randomUUID(),
              status: "pending",
              requesterId,
            },
            select: privacySelect,
          });

          await appendAuditRow(db, {
            action: "data_request.create",
            actorId: input.actorId,
            actorRole: input.actorRole,
            metadata: { type: input.type },
            outcome: "done",
            targetId: row.slug,
            targetType: "privacy_request",
          });

          return toDataRequest(row);
        },
      }),

    readProfileSnapshot: (actorId) =>
      Effect.tryPromise({
        catch: (cause) => asStudentError(cause, "could_not_load_your_profile"),
        try: async () => {
          const numericId = toBigIntId(actorId);

          if (numericId === null) {
            return null;
          }

          const user = await db.user.findFirst({
            select: profileSnapshotSelect,
            where: {
              archivedAt: null,
              id: numericId,
              role: "student",
            },
          });

          if (user === null) {
            return null;
          }

          const catalog = (
            await db.skill.findMany({
              orderBy: { name: "asc" },
              select: { name: true, slug: true },
              where: { archivedAt: null },
            })
          ).map((row) => decodeRow(skillOptionRowSchema, row));

          return snapshotOf(decodeRow(profileSnapshotRowSchema, user), catalog);
        },
      }),

    readImageMaxBytes: Effect.tryPromise({
      catch: () => studentDatabaseError("could_not_read_the_image_limit"),
      try: async () => {
        const setting = await db.systemSetting.findUnique({
          select: { settingValue: true },
          where: { settingKey: "files.max_size_bytes.image" },
        });

        return parseImageMaxBytes(
          setting === null
            ? null
            : decodeRow(settingValueRowSchema, setting).settingValue
        );
      },
    }),

    saveStudentPersonal: (input: SaveStudentPersonalInput) =>
      Effect.tryPromise({
        catch: (cause) =>
          asStudentError(cause, "could_not_save_your_personal_information"),
        try: async () =>
          await (async () => {
            const userId = toBigIntId(input.actorId);

            if (userId === null) {
              throw studentNotFoundError("student_record_not_found");
            }

            const user = await db.user.findFirst({
              select: {
                address: true,
                id: true,
                phoneNumber: true,
                postalCode: true,
                slug: true,
                studentProfile: { select: { bio: true, id: true } },
              },
              where: {
                archivedAt: null,
                id: userId,
                role: "student",
              },
            });

            if (user === null) {
              throw studentNotFoundError("student_record_not_found");
            }

            const decodedUser = decodeRow(personalUserRowSchema, user);

            if (decodedUser.studentProfile === null) {
              throw studentNotFoundError("student_record_not_found");
            }

            const changes: ProfileChange[] = [];

            const compare = (
              label: string,
              before: string | null,
              after: string | null
            ) => {
              const cleanBefore =
                before === null || before.trim().length === 0 ? null : before;

              const cleanAfter =
                after === null || after.trim().length === 0 ? null : after;

              if (cleanBefore !== cleanAfter) {
                changes.push({ after: cleanAfter, before: cleanBefore, label });
              }
            };

            compare("Phone number", decodedUser.phoneNumber, input.phoneNumber);
            compare("Address", decodedUser.address, input.address);
            compare("Postal code", decodedUser.postalCode, input.postalCode);

            if (input.bio !== undefined) {
              compare("Bio", decodedUser.studentProfile.bio, input.bio);
            }

            if (changes.length > 0) {
              await db.user.update({
                data: {
                  address: input.address,
                  phoneNumber: input.phoneNumber,
                  postalCode: input.postalCode,
                },
                where: { id: decodedUser.id },
              });

              if (input.bio !== undefined) {
                await db.studentProfile.update({
                  data: { bio: input.bio },
                  where: { id: decodedUser.studentProfile.id },
                });
              }

              await appendAuditRow(db, {
                action: "profile.personal.update",
                actorId: input.actorId,
                actorRole: input.actorRole,
                metadata: {
                  fields: changes.map((change) => change.label),
                },
                outcome: "done",
                targetId: decodedUser.slug,
                targetType: "user",
              });
            }

            return {
              changes,
            } satisfies SaveStudentPersonalResult;
          })(),
      }),

    saveStudentSkills: (input: SaveStudentSkillsInput) =>
      Effect.tryPromise({
        catch: (cause) => asStudentError(cause, "could_not_save_your_skills"),
        try: async () =>
          await (async () => {
            const userId = toBigIntId(input.actorId);

            if (userId === null) {
              throw studentNotFoundError("student_record_not_found");
            }

            const user = await db.user.findFirst({
              select: {
                id: true,
                slug: true,
                studentProfile: {
                  select: { id: true, preferredLocations: true },
                },
                studentSkills: {
                  select: {
                    id: true,
                    skill: { select: { name: true, slug: true } },
                    skillId: true,
                  },
                },
              },
              where: {
                archivedAt: null,
                id: userId,
                role: "student",
              },
            });

            if (user === null) {
              throw studentNotFoundError("student_record_not_found");
            }

            const decodedUser = decodeRow(skillsUserRowSchema, user);

            if (decodedUser.studentProfile === null) {
              throw studentNotFoundError("student_record_not_found");
            }

            const desired = (
              await db.skill.findMany({
                select: { id: true, name: true, slug: true },
                where: {
                  archivedAt: null,
                  slug: { in: input.skillSlugs },
                },
              })
            ).map((row) => decodeRow(skillRowSchema, row));

            if (desired.length !== input.skillSlugs.length) {
              throw studentValidationError("choose_skills_from_the_catalog");
            }

            const existingSlugs = new Set(
              decodedUser.studentSkills.map((row) => row.skill.slug)
            );

            const desiredSlugs = new Set(desired.map((skill) => skill.slug));

            const added = desired
              .filter((skill) => !existingSlugs.has(skill.slug))
              .toSorted((left, right) => left.name.localeCompare(right.name));

            const removed = decodedUser.studentSkills
              .filter((row) => !desiredSlugs.has(row.skill.slug))
              .map((row) => row.skill.name)
              .toSorted((left, right) => left.localeCompare(right));

            const desiredNames = desired
              .map((skill) => skill.name)
              .toSorted((left, right) => left.localeCompare(right));

            const existingNames = decodedUser.studentSkills
              .map((row) => row.skill.name)
              .toSorted((left, right) => left.localeCompare(right));

            const changes: ProfileChange[] = [];

            if (added.length > 0 || removed.length > 0) {
              changes.push({
                after:
                  desiredNames.length === 0 ? null : desiredNames.join(", "),
                before:
                  existingNames.length === 0 ? null : existingNames.join(", "),
                label: "Skills",
              });
            }

            const preferredChanged =
              input.preferredLocations !== undefined &&
              (decodedUser.studentProfile.preferredLocations ?? null) !==
                (input.preferredLocations ?? null);

            if (preferredChanged) {
              changes.push({
                after: input.preferredLocations ?? null,
                before: decodedUser.studentProfile.preferredLocations ?? null,
                label: "Preferred locations",
              });
            }

            if (changes.length > 0) {
              const removeIds = decodedUser.studentSkills
                .filter((row) => !desiredSlugs.has(row.skill.slug))
                .map((row) => row.id);

              if (removeIds.length > 0) {
                await db.studentSkill.deleteMany({
                  where: { id: { in: removeIds } },
                });
              }

              const existingIds = new Set(
                decodedUser.studentSkills.map((row) => row.skillId)
              );

              const createRows = desired
                .filter((skill) => !existingIds.has(skill.id))
                .map((skill) => ({ skillId: skill.id, studentId: userId }));

              if (createRows.length > 0) {
                await db.studentSkill.createMany({
                  data: createRows,
                  skipDuplicates: true,
                });
              }

              if (preferredChanged) {
                await db.studentProfile.update({
                  data: {
                    preferredLocations: input.preferredLocations ?? null,
                  },
                  where: { id: decodedUser.studentProfile.id },
                });
              }

              await appendAuditRow(db, {
                action: "profile.skills.update",
                actorId: input.actorId,
                actorRole: input.actorRole,
                metadata: {
                  added: added.map((skill) => skill.name),
                  preferredLocationsChanged: preferredChanged,
                  removed,
                },
                outcome: "done",
                targetId: decodedUser.slug,
                targetType: "user",
              });
            }

            return {
              added: added.map((skill) => skill.name),
              changes,
              preferredLocations:
                input.preferredLocations === undefined
                  ? decodedUser.studentProfile.preferredLocations
                  : input.preferredLocations,
              removed,
              selectedCount: desired.length,
            } satisfies SaveStudentSkillsResult;
          })(),
      }),

    createAccountCorrection: (input: CreateAccountCorrectionInput) =>
      Effect.tryPromise({
        catch: (cause) =>
          asStudentError(cause, "could_not_save_the_correction_request"),
        try: async () =>
          await (async () => {
            const userId = toBigIntId(input.actorId);

            if (userId === null) {
              throw studentNotFoundError("student_record_not_found");
            }

            const user = await db.user.findFirst({
              select: { id: true },
              where: {
                archivedAt: null,
                id: userId,
                role: "student",
              },
            });

            if (user === null) {
              throw studentNotFoundError("student_record_not_found");
            }

            const decodedUser = decodeRow(idRowSchema, user);

            const createdRow = decodeRow(
              createdCorrectionRowSchema,
              await db.accountCorrectionRequest.create({
                data: {
                  previousValues: input.previousValues,
                  proposedChanges: input.proposedChanges,
                  reason: input.reason,
                  recordVersion: input.recordVersion,
                  requesterId: decodedUser.id,
                  slug: `account-correction-${randomUUID()}`,
                  status: "pending",
                  targetUserId: decodedUser.id,
                },
                select: {
                  createdAt: true,
                  id: true,
                  previousValues: true,
                  proposedChanges: true,
                  reason: true,
                  reviewReason: true,
                  reviewedAt: true,
                  slug: true,
                  status: true,
                },
              })
            );

            await appendAuditRow(db, {
              action: "account_correction_request.create",
              actorId: input.actorId,
              actorRole: input.actorRole,
              metadata: {
                fields: Object.keys(input.proposedChanges),
              },
              outcome: "done",
              targetId: createdRow.slug,
              targetType: "account_correction_request",
            });

            const adminRow = await db.user.findFirst({
              orderBy: { id: "asc" },
              select: { id: true },
              where: { archivedAt: null, role: "admin", status: "active" },
            });

            const admin =
              adminRow === null ? null : decodeRow(idRowSchema, adminRow);

            if (admin !== null) {
              const thread = decodeRow(
                slugRowSchema,
                await db.communicationThread.create({
                  data: {
                    createdById: decodedUser.id,
                    slug: `inbox-${randomUUID()}`,
                    status: "open",
                    subjectId: createdRow.id,
                    subjectSlug: createdRow.slug,
                    subjectType: "account_correction",
                    threadParticipants: {
                      create: [
                        {
                          lastReadAt: createdRow.createdAt,
                          participantRole: "student",
                          userId: decodedUser.id,
                        },
                        {
                          lastReadAt: null,
                          participantRole: "admin",
                          userId: admin.id,
                        },
                      ],
                    },
                    title: "Account correction",
                  },
                  select: { slug: true },
                })
              );

              await appendAuditRow(db, {
                action: "inbox.thread.start",
                actorId: input.actorId,
                actorRole: input.actorRole,
                metadata: {
                  subjectSlug: createdRow.slug,
                  subjectType: "account_correction",
                },
                outcome: "done",
                targetId: thread.slug,
                targetType: "communication_thread",
              });
            }

            return toCorrectionRow(createdRow);
          })(),
      }),

    saveProfilePhoto: (input: SaveProfilePhotoInput) =>
      Effect.tryPromise({
        catch: (cause) =>
          asStudentError(cause, "could_not_save_the_profile_photo"),
        try: async () =>
          await (async () => {
            const userId = toBigIntId(input.actorId);

            if (userId === null) {
              throw studentNotFoundError("student_record_not_found");
            }

            const user = await db.user.findFirst({
              select: { id: true, image: true },
              where: {
                archivedAt: null,
                id: userId,
                role: "student",
              },
            });

            if (user === null) {
              throw studentNotFoundError("student_record_not_found");
            }

            const decodedUser = decodeRow(userImageRowSchema, user);
            const previousSlug = profilePhotoSlugFromImage(decodedUser.image);

            const previousFileRow =
              previousSlug === null
                ? null
                : await db.file.findUnique({
                    select: { originalFilename: true },
                    where: { slug: previousSlug },
                  });

            const previousFile =
              previousFileRow === null
                ? null
                : decodeRow(originalFilenameRowSchema, previousFileRow);

            const created = decodeRow(
              slugRowSchema,
              await db.file.create({
                data: {
                  mimeType: input.mimeType,
                  originalFilename: input.fileName,
                  scanStatus: "pending",
                  sizeBytes: BigInt(input.sizeBytes),
                  slug: randomUUID(),
                  storageKey: input.storageKey,
                  uploadedById: decodedUser.id,
                  visibility: "private",
                },
                select: { slug: true },
              })
            );

            await db.user.update({
              data: { image: profilePhotoPath(created.slug) },
              where: { id: decodedUser.id },
            });

            await appendAuditRow(db, {
              action: "profile.photo.update",
              actorId: input.actorId,
              actorRole: input.actorRole,
              metadata: {
                fileName: input.fileName,
                previousFileName: previousFile?.originalFilename ?? null,
              },
              outcome: "done",
              targetId: created.slug,
              targetType: "file",
            });

            return {
              fileName: input.fileName,
              fileSlug: created.slug,
              previousFileName: previousFile?.originalFilename ?? null,
            } satisfies SaveProfilePhotoResult;
          })(),
      }),

    removeProfilePhoto: (actorId) =>
      Effect.tryPromise({
        catch: (cause) =>
          asStudentError(cause, "could_not_remove_the_profile_photo"),
        try: async () =>
          await (async () => {
            const userId = toBigIntId(actorId);

            if (userId === null) {
              throw studentNotFoundError("student_record_not_found");
            }

            const user = await db.user.findFirst({
              select: { id: true, image: true, slug: true },
              where: {
                archivedAt: null,
                id: userId,
                role: "student",
              },
            });

            if (user === null) {
              throw studentNotFoundError("student_record_not_found");
            }

            const decodedUser = decodeRow(userImageSlugRowSchema, user);

            if (decodedUser.image === null || decodedUser.image.length === 0) {
              return {
                hadPhoto: false,
                previousFileName: null,
              } satisfies RemoveProfilePhotoResult;
            }

            const previousSlug = profilePhotoSlugFromImage(decodedUser.image);

            const previousFileRow =
              previousSlug === null
                ? null
                : await db.file.findUnique({
                    select: { originalFilename: true },
                    where: { slug: previousSlug },
                  });

            const previousFile =
              previousFileRow === null
                ? null
                : decodeRow(originalFilenameRowSchema, previousFileRow);

            await db.user.update({
              data: { image: null },
              where: { id: decodedUser.id },
            });

            await appendAuditRow(db, {
              action: "profile.photo.remove",
              actorId,
              actorRole: "student",
              metadata: {
                fileName: previousFile?.originalFilename ?? null,
              },
              outcome: "done",
              targetId: previousSlug ?? decodedUser.slug,
              targetType: previousSlug === null ? "user" : "file",
            });

            return {
              hadPhoto: true,
              previousFileName: previousFile?.originalFilename ?? null,
            } satisfies RemoveProfilePhotoResult;
          })(),
      }),

    openProfilePhoto: (input) =>
      Effect.tryPromise({
        catch: () => studentDatabaseError("could_not_read_the_profile_photo"),
        try: async () => {
          const userId = toBigIntId(input.actorId);

          if (userId === null) {
            return null;
          }

          const file = await db.file.findFirst({
            select: {
              mimeType: true,
              originalFilename: true,
              scanStatus: true,
              storageKey: true,
            },
            where: {
              slug: input.fileSlug,
              uploadedById: userId,
            },
          });

          if (file === null) {
            return null;
          }

          const decodedFile = decodeRow(profilePhotoFileRowSchema, file);

          if (decodedFile.scanStatus === "infected") {
            return null;
          }

          const ownerRow = await db.user.findFirst({
            select: { id: true },
            where: {
              id: userId,
              image: profilePhotoPath(input.fileSlug),
            },
          });

          if (ownerRow === null) {
            return null;
          }

          decodeRow(idRowSchema, ownerRow);

          return {
            fileName: decodedFile.originalFilename,
            mimeType: decodedFile.mimeType,
            storageKey: decodedFile.storageKey,
          };
        },
      }),
  }) satisfies StudentsRepositoryContract;

const runOnRepository = <A, E>(
  use: (
    repository: StudentsRepositoryContract
  ) => Effect.Effect<A, E, TransactionService>
) => withActiveDatabase((db) => use(createStudentsRepositoryFor(db)));

export const createPrismaStudentsRepository = () => {
  const repository: StudentsRepositoryContract = {
    listStudents: (viewer) =>
      runOnRepository((repo) => repo.listStudents(viewer)),
    getStudent: (id, viewer) =>
      runOnRepository((repo) => repo.getStudent(id, viewer)),
    listOptions: runOnRepository((repo) => repo.listOptions),
    findProgram: (code) => runOnRepository((repo) => repo.findProgram(code)),
    findSectionCourse: (input) =>
      runOnRepository((repo) => repo.findSectionCourse(input)),
    findActiveStudent: (studentId) =>
      runOnRepository((repo) => repo.findActiveStudent(studentId)),
    findStudentByEmail: (email) =>
      runOnRepository((repo) => repo.findStudentByEmail(email)),
    countLivePlacements: (profileId) =>
      runOnRepository((repo) => repo.countLivePlacements(profileId)),
    saveStudent: (record) =>
      runOnRepository((repo) => repo.saveStudent(record)),
    saveImportRows: (input) =>
      runOnRepository((repo) => repo.saveImportRows(input)),
    selectAccountCandidates: (profileIds) =>
      runOnRepository((repo) => repo.selectAccountCandidates(profileIds)),
    createAccounts: (input) =>
      runOnRepository((repo) => repo.createAccounts(input)),
    findProfileByUser: (userId) =>
      runOnRepository((repo) => repo.findProfileByUser(userId)),
    listDataRequests: (profileId) =>
      runOnRepository((repo) => repo.listDataRequests(profileId)),
    createDataRequest: (input) =>
      runOnRepository((repo) => repo.createDataRequest(input)),
    readProfileSnapshot: (actorId) =>
      runOnRepository((repo) => repo.readProfileSnapshot(actorId)),
    readImageMaxBytes: runOnRepository((repo) => repo.readImageMaxBytes),
    saveStudentPersonal: (input) =>
      runOnRepository((repo) => repo.saveStudentPersonal(input)),
    saveStudentSkills: (input) =>
      runOnRepository((repo) => repo.saveStudentSkills(input)),
    createAccountCorrection: (input) =>
      runOnRepository((repo) => repo.createAccountCorrection(input)),
    saveProfilePhoto: (input) =>
      runOnRepository((repo) => repo.saveProfilePhoto(input)),
    removeProfilePhoto: (actorId) =>
      runOnRepository((repo) => repo.removeProfilePhoto(actorId)),
    openProfilePhoto: (input) =>
      runOnRepository((repo) => repo.openProfilePhoto(input)),
  };

  return repository;
};

const saveImportRow = async (
  tx: TransactionClient,
  actorId: string,
  actorRole: string,
  row: ImportSaveRow
) => {
  await saveStudentRecord(tx, {
    actionCreate: "student.import_create",
    actionUpdate: "student.import_update",
    actorId,
    actorRole,
    fields: row,
    id: row.existingProfileId,
    metadata: { line: String(row.line) },
  });
};
