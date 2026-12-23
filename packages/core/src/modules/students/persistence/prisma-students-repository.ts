import { randomUUID } from "node:crypto";

import { Prisma } from "@catalyst-v2/db/generated";
import type { AuditInput } from "@core/modules/audit/audit.public";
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
  ProfileChange,
  ProfileSkillOption,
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
import { decodeRowResult, liftRowResult } from "@core/shared/persistence-row";
import type { RowDecodeError } from "@core/shared/persistence-row";
import type { DatabaseClient } from "@core/shared/transaction";
import { withActiveDatabase } from "@core/shared/transaction";
import { Effect, Predicate, Result, Schema } from "effect";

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

const trimmedEmailOr = (trimmedEmail: string, fallback: string) =>
  trimmedEmail.length > 0 ? trimmedEmail : fallback;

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

const toStudent = (rowInput: StudentRecord) =>
  Result.map(decodeRowResult(studentRecordSchema, rowInput), (row) => {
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
    } satisfies StudentRow;
  });

const toDetail = (rowInput: StudentRecord) =>
  Result.flatMap(decodeRowResult(studentRecordSchema, rowInput), (row) =>
    Result.map(toStudent(row), (student) => {
      const [enrollment] = row.enrollments;

      return {
        ...student,
        extensionName: row.extensionName ?? "",
        firstName: row.givenName,
        middleName: row.middleName ?? "",
        programId: enrollment?.program.slug ?? "",
        surname: row.surname,
      } satisfies StudentDetail;
    })
  );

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
    viewer.role === "company_representative" &&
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
}) =>
  Result.map(decodeRowResult(programOptionRowSchema, rowInput), (row) => ({
    code: row.abbreviation.toUpperCase(),
    id: row.slug,
    name: row.name,
    ojtStartYear: row.ojtStartYear,
  }));

const toSectionCourseOption = (rowInput: {
  generatedName: string;
  program: { slug: string };
  slug: string;
  term: { slug: string };
  yearLevel: number;
}) =>
  Result.map(
    decodeRowResult(sectionCourseOptionRowSchema, rowInput),
    (row) => ({
      courseCode: "",
      id: row.slug,
      programId: row.program.slug,
      sectionCode: row.generatedName,
      termId: row.term.slug,
      yearLevel: row.yearLevel,
    })
  );

const sectionCourseFrom = (
  row: {
    generatedName: string;
    program: { slug: string };
    slug: string;
    term: { slug: string };
    yearLevel: number;
  },
  courseCode: string
) =>
  Result.map(toSectionCourseOption(row), (option) => ({
    ...option,
    courseCode: courseCode.trim().toUpperCase(),
  }));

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

  return Result.map(
    Result.all({
      program: decodeRowResult(programRefRowSchema, program),
      section: decodeRowResult(idRowSchema, section),
      term: decodeRowResult(idRowSchema, term),
    }),
    ({ program: decodedProgram, section: decodedSection, term: decodedTerm }) =>
      ({
        institutionId: decodedProgram.institutionId,
        programId: decodedProgram.id,
        sectionId: decodedSection.id,
        termId: decodedTerm.id,
      }) satisfies EnrollmentRefs
  );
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

  const decodedRefs = await resolveEnrollmentRefs(
    tx,
    fields.programId,
    fields.sectionCourseId,
    fields.termId
  );

  if (Result.isFailure(decodedRefs)) {
    return Result.fail(decodedRefs.failure);
  }

  const refs = decodedRefs.success;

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

    const decodedExisting = decodeRowResult(existingStudentRowSchema, existing);

    if (Result.isFailure(decodedExisting)) {
      return Result.fail(decodedExisting.failure);
    }

    ({ id: userId, slug } = decodedExisting.success);
    await tx.user.update({
      data: {
        email: trimmedEmailOr(trimmedEmail, existing.email),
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
        email: trimmedEmailOr(trimmedEmail, placeholderEmail(fields.studentId)),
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

    const decodedCreated = decodeRowResult(idSlugRowSchema, created);

    if (Result.isFailure(decodedCreated)) {
      return Result.fail(decodedCreated.failure);
    }

    ({ id: userId, slug } = decodedCreated.success);
    await tx.studentProfile.create({
      data: { studentId: fields.studentId, userId },
    });
  }

  await upsertEnrollment(tx, userId, refs, fields.yearLevel);

  return Result.succeed({
    auditEvents: [
      {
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
      },
    ] satisfies AuditInput[],
    id: slug,
  });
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

const toDataRequest = (rowInput: PrivacyRecord) =>
  Result.map(
    decodeRowResult(privacyRecordSchema, rowInput),
    (row) =>
      ({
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
      }) satisfies DataRequestRow
  );

const resolveStudentUserId = async (
  db: Pick<DatabaseClient, "user">,
  slug: string
) => {
  const user = await db.user.findFirst({
    select: { id: true },
    where: { archivedAt: null, role: "student", slug },
  });

  return user === null
    ? Result.succeed(null)
    : Result.map(decodeRowResult(idRowSchema, user), (decoded) => decoded.id);
};

const createAccount = async (
  tx: TransactionClient,
  actorId: string,
  actorRole: string,
  account: NewStudentAccount
) => {
  const user = await tx.user.findFirst({
    select: { id: true, slug: true },
    where: {
      archivedAt: null,
      banned: false,
      status: "pending_activation",
      accounts: { none: {} },
      role: "student",
      slug: account.profileId,
    },
  });

  if (user === null) {
    throw new Error("Student not found.");
  }

  const decodedUserResult = decodeRowResult(idSlugRowSchema, user);

  if (Result.isFailure(decodedUserResult)) {
    return Result.fail(decodedUserResult.failure);
  }

  const decodedUser = decodedUserResult.success;

  await tx.job.create({
    data: {
      jobType: "email_notification",
      subjectType: "activation",
      nextAttemptAt: account.releaseAt,
      subjectId: decodedUser.id,
      idempotencyKey: `activation:${String(decodedUser.id)}`,
    },
  });

  return Result.succeed({
    auditEvents: [
      {
        action: "account.created",
        actorId,
        actorRole,
        metadata: { studentId: account.studentId },
        outcome: "done",
        targetId: decodedUser.slug,
        targetType: "user",
      },
    ] satisfies AuditInput[],
    userId: String(decodedUser.id),
  });
};

const asStudentError = (cause: unknown, reason: StudentDatabaseReason) =>
  isStudentError(cause) ? cause : studentDatabaseError(reason, cause);

const decode = <A>(
  reason: StudentDatabaseReason,
  result: Result.Result<A, RowDecodeError>
) => liftRowResult(result, (cause) => asStudentError(cause, reason));

const dateOnlyOf = (date: Date) => date.toISOString().slice(0, 10);

const jsonTextRecord = (value: Prisma.JsonValue | null) => {
  if (value === null || !Predicate.isObject(value) || Array.isArray(value)) {
    return null;
  }

  const entries: [string, string | null][] = [];

  for (const [key, raw] of Object.entries(value)) {
    if (raw === null) {
      entries.push([key, null]);
    } else if (Schema.is(Schema.String)(raw)) {
      entries.push([key, raw]);
    }
  }

  return entries.length === 0 ? null : Object.fromEntries(entries);
};

const statusOfCorrection = (status: string) =>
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
}) =>
  Result.map(decodeRowResult(correctionRowSchema, rowInput), (row) => ({
    createdAt: row.createdAt.toISOString(),
    id: row.slug,
    previousValues: jsonTextRecord(row.previousValues),
    proposedChanges: jsonTextRecord(row.proposedChanges) ?? {},
    reason: row.reason,
    reviewReason: row.reviewReason,
    reviewedAt: row.reviewedAt === null ? null : row.reviewedAt.toISOString(),
    status: statusOfCorrection(row.status),
  }));

const toResumeLink = (fileInput: {
  createdAt: Date;
  originalFilename: string;
  sizeBytes: bigint;
  slug: string;
}) =>
  Result.map(decodeRowResult(resumeFileRowSchema, fileInput), (file) => ({
    fileName: file.originalFilename,
    sizeBytes: Number(file.sizeBytes),
    slug: file.slug,
    uploadedAt: file.createdAt.toISOString(),
  }));

const parseImageMaxBytes = (value: Prisma.JsonValue | null | undefined) => {
  if (Schema.is(Schema.Finite)(value) && Number.isInteger(value) && value > 0) {
    return value;
  }

  if (Schema.is(Schema.String)(value)) {
    const parsed = Math.trunc(Number(value));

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
) =>
  Result.flatMap(
    decodeRowResult(profileSnapshotRowSchema, userInput),
    (user) => {
      if (user.studentProfile === null) {
        return Result.succeed(null);
      }

      const profile = user.studentProfile;
      const [enrollment] = user.enrollments;
      const [placement] = user.placementsStudent;

      const skills = user.studentSkills
        .filter((row) => row.skill.archivedAt === null)
        .map((row) => ({ name: row.skill.name, slug: row.skill.slug }))
        .toSorted((left, right) => left.name.localeCompare(right.name));

      return Result.map(
        Result.all({
          corrections: Result.all(
            user.accountCorrectionRequestsTargetUser.map(toCorrectionRow)
          ),
          resume:
            user.studentProfile.resumeFile === null
              ? Result.succeed(null)
              : toResumeLink(user.studentProfile.resumeFile),
        }),
        ({ corrections, resume }) => ({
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
          corrections,
          enrollment:
            enrollment === undefined
              ? null
              : {
                  institutionName: enrollment.program.institution.name,
                  programAbbreviation: enrollment.program.abbreviation,
                  programName: enrollment.program.name,
                  requiredHoursDefault: enrollment.program.requiredHoursDefault,
                  sectionName:
                    enrollment.section?.generatedName ?? "Not assigned",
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
            bio: profile.bio,
            preferredLocations: profile.preferredLocations,
            resume,
            studentId: profile.studentId,
          },
          skills,
        })
      );
    }
  );

const cleanProfileValue = (value: string | null) =>
  value === null || value.trim().length === 0 ? null : value;

const profileChangeOf = (
  label: string,
  before: string | null,
  after: string | null
) => {
  const cleanBefore = cleanProfileValue(before);
  const cleanAfter = cleanProfileValue(after);

  return cleanBefore === cleanAfter
    ? null
    : ({
        after: cleanAfter,
        before: cleanBefore,
        label,
      } satisfies ProfileChange);
};

interface InitialIdentity {
  birthday?: Date;
  gender?: string;
}

const initialIdentity = (
  user: { birthday: Date | null; gender: string | null },
  input: SaveStudentPersonalInput
) => {
  const data: InitialIdentity = {};

  if (user.birthday === null && input.birthday !== undefined) {
    data.birthday = new Date(input.birthday);
  }

  if ((user.gender ?? "").trim() === "" && input.gender !== undefined) {
    data.gender = input.gender;
  }

  return data;
};

const saveStudentPersonalRecord = async (
  db: DatabaseClient,
  input: SaveStudentPersonalInput
) => {
  const userId = toBigIntId(input.actorId);

  if (userId === null) {
    throw studentNotFoundError("student_record_not_found");
  }

  const user = await db.user.findFirst({
    select: {
      address: true,
      birthday: true,
      gender: true,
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

  const decodedUserResult = decodeRowResult(personalUserRowSchema, user);

  if (Result.isFailure(decodedUserResult)) {
    return Result.fail(decodedUserResult.failure);
  }

  const decodedUser = decodedUserResult.success;

  if (decodedUser.studentProfile === null) {
    throw studentNotFoundError("student_record_not_found");
  }

  const identity = initialIdentity(user, input);

  const changes = [
    identity.birthday === undefined
      ? null
      : profileChangeOf("Birthday", null, dateOnlyOf(identity.birthday)),
    identity.gender === undefined
      ? null
      : profileChangeOf("Gender", null, identity.gender),
    profileChangeOf("Phone number", decodedUser.phoneNumber, input.phoneNumber),
    profileChangeOf("Address", decodedUser.address, input.address),
    profileChangeOf("Postal code", decodedUser.postalCode, input.postalCode),
    input.bio === undefined
      ? null
      : profileChangeOf("Bio", decodedUser.studentProfile.bio, input.bio),
  ].flatMap((change) => (change === null ? [] : [change]));

  if (changes.length > 0) {
    await db.user.update({
      data: {
        ...identity,
        address: input.address,
        phoneNumber: input.phoneNumber,
        postalCode: input.postalCode,
      },
      where: {
        id: decodedUser.id,
        birthday: user.birthday,
        gender: user.gender,
      },
    });

    if (input.bio !== undefined) {
      await db.studentProfile.update({
        data: { bio: input.bio },
        where: { id: decodedUser.studentProfile.id },
      });
    }
  }

  const auditEvents: AuditInput[] =
    changes.length > 0
      ? [
          {
            action: "profile.personal.update",
            actorId: input.actorId,
            actorRole: input.actorRole,
            metadata: {
              fields: changes.map((change) => change.label),
            },
            outcome: "done",
            targetId: decodedUser.slug,
            targetType: "user",
          },
        ]
      : [];

  return Result.succeed({
    auditEvents,
    changes,
  } satisfies SaveStudentPersonalResult);
};

interface StudentSkillRow {
  id: bigint;
  skill: { name: string; slug: string };
  skillId: bigint;
}

interface DesiredSkill {
  id: bigint;
  name: string;
  slug: string;
}

const studentSkillsUserFor = async (db: DatabaseClient, actorId: string) => {
  const userId = toBigIntId(actorId);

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

  const decodedUserResult = decodeRowResult(skillsUserRowSchema, user);

  if (Result.isFailure(decodedUserResult)) {
    return Result.fail(decodedUserResult.failure);
  }

  const decodedUser = decodedUserResult.success;
  const profile = decodedUser.studentProfile;

  if (profile === null) {
    throw studentNotFoundError("student_record_not_found");
  }

  return Result.succeed({ decodedUser, profile, userId });
};

const desiredSkillsFor = async (
  db: DatabaseClient,
  skillSlugs: readonly string[]
) => {
  const rows = await db.skill.findMany({
    select: { id: true, name: true, slug: true },
    where: {
      archivedAt: null,
      slug: { in: [...skillSlugs] },
    },
  });

  const decoded = Result.all(
    rows.map((row) => decodeRowResult(skillRowSchema, row))
  );

  if (Result.isFailure(decoded)) {
    return Result.fail(decoded.failure);
  }

  const desired = decoded.success;

  if (desired.length !== skillSlugs.length) {
    throw studentValidationError("choose_skills_from_the_catalog");
  }

  return Result.succeed(desired);
};

const skillsPlanFor = (
  decodedUser: { studentSkills: readonly StudentSkillRow[] },
  profile: { preferredLocations: string | null },
  desired: readonly DesiredSkill[],
  input: SaveStudentSkillsInput
) => {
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
      after: desiredNames.length === 0 ? null : desiredNames.join(", "),
      before: existingNames.length === 0 ? null : existingNames.join(", "),
      label: "Skills",
    });
  }

  const preferredChanged =
    input.preferredLocations !== undefined &&
    (profile.preferredLocations ?? null) !== (input.preferredLocations ?? null);

  if (preferredChanged) {
    changes.push({
      after: input.preferredLocations ?? null,
      before: profile.preferredLocations ?? null,
      label: "Preferred locations",
    });
  }

  const existingIds = new Set(
    decodedUser.studentSkills.map((row) => row.skillId)
  );

  return {
    added,
    changes,
    createSkillIds: desired.flatMap((skill) =>
      existingIds.has(skill.id) ? [] : [skill.id]
    ),
    preferredChanged,
    removeIds: decodedUser.studentSkills.flatMap((row) =>
      desiredSlugs.has(row.skill.slug) ? [] : [row.id]
    ),
    removed,
  };
};

const applySkillsPlan = async (
  db: DatabaseClient,
  target: { profileId: bigint; slug: string; userId: bigint },
  plan: ReturnType<typeof skillsPlanFor>,
  input: SaveStudentSkillsInput
) => {
  if (plan.removeIds.length > 0) {
    await db.studentSkill.deleteMany({
      where: { id: { in: plan.removeIds } },
    });
  }

  const createRows = plan.createSkillIds.map((skillId) => ({
    skillId,
    studentId: target.userId,
  }));

  if (createRows.length > 0) {
    await db.studentSkill.createMany({
      data: createRows,
      skipDuplicates: true,
    });
  }

  if (plan.preferredChanged) {
    await db.studentProfile.update({
      data: {
        preferredLocations: input.preferredLocations ?? null,
      },
      where: { id: target.profileId },
    });
  }

  return [
    {
      action: "profile.skills.update",
      actorId: input.actorId,
      actorRole: input.actorRole,
      metadata: {
        added: plan.added.map((skill) => skill.name),
        preferredLocationsChanged: plan.preferredChanged,
        removed: plan.removed,
      },
      outcome: "done",
      targetId: target.slug,
      targetType: "user",
    },
  ] satisfies AuditInput[];
};

const saveStudentSkillsRecord = async (
  db: DatabaseClient,
  input: SaveStudentSkillsInput
) => {
  const userResult = await studentSkillsUserFor(db, input.actorId);

  if (Result.isFailure(userResult)) {
    return Result.fail(userResult.failure);
  }

  const { decodedUser, profile, userId } = userResult.success;

  const desiredResult = await desiredSkillsFor(db, input.skillSlugs);

  if (Result.isFailure(desiredResult)) {
    return Result.fail(desiredResult.failure);
  }

  const desired = desiredResult.success;

  const plan = skillsPlanFor(decodedUser, profile, desired, input);

  const auditEvents: AuditInput[] =
    plan.changes.length > 0
      ? await applySkillsPlan(
          db,
          { profileId: profile.id, slug: decodedUser.slug, userId },
          plan,
          input
        )
      : [];

  return Result.succeed({
    added: plan.added.map((skill) => skill.name),
    auditEvents,
    changes: plan.changes,
    preferredLocations:
      input.preferredLocations === undefined
        ? profile.preferredLocations
        : input.preferredLocations,
    removed: plan.removed,
    selectedCount: desired.length,
  } satisfies SaveStudentSkillsResult);
};

const createAccountCorrectionRecord = async (
  db: DatabaseClient,
  input: CreateAccountCorrectionInput
) => {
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

  const decodedUserResult = decodeRowResult(idRowSchema, user);

  if (Result.isFailure(decodedUserResult)) {
    return Result.fail(decodedUserResult.failure);
  }

  const decodedUser = decodedUserResult.success;

  const adminRow = await db.user.findFirst({
    orderBy: { id: "asc" },
    select: { id: true },
    where: { archivedAt: null, role: "admin", status: "active" },
  });

  const adminResult =
    adminRow === null
      ? Result.succeed(null)
      : decodeRowResult(idRowSchema, adminRow);

  if (Result.isFailure(adminResult)) {
    return Result.fail(adminResult.failure);
  }

  const admin = adminResult.success;

  const createdRowResult = decodeRowResult(
    createdCorrectionRowSchema,
    await db.accountCorrectionRequest.create({
      data: {
        previousValues: input.previousValues,
        proposedChanges: input.proposedChanges,
        reason: input.reason,
        recordVersion: input.recordVersion,
        requesterId: decodedUser.id,
        reviewerId: admin?.id ?? null,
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

  if (Result.isFailure(createdRowResult)) {
    return Result.fail(createdRowResult.failure);
  }

  const createdRow = createdRowResult.success;

  const auditEvents: AuditInput[] = [
    {
      action: "account_correction_request.create",
      actorId: input.actorId,
      actorRole: input.actorRole,
      metadata: {
        fields: Object.keys(input.proposedChanges),
      },
      outcome: "done",
      targetId: createdRow.slug,
      targetType: "account_correction_request",
    },
  ];

  if (admin !== null) {
    const threadResult = decodeRowResult(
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

    if (Result.isFailure(threadResult)) {
      return Result.fail(threadResult.failure);
    }

    const thread = threadResult.success;

    auditEvents.push({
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

  return Result.map(toCorrectionRow(createdRow), (correction) => ({
    auditEvents,
    correction,
  }));
};

const saveProfilePhotoRecord = async (
  db: DatabaseClient,
  input: SaveProfilePhotoInput
) => {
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

  const decodedUserResult = decodeRowResult(userImageRowSchema, user);

  if (Result.isFailure(decodedUserResult)) {
    return Result.fail(decodedUserResult.failure);
  }

  const decodedUser = decodedUserResult.success;
  const previousSlug = profilePhotoSlugFromImage(decodedUser.image);

  const previousFileRow =
    previousSlug === null
      ? null
      : await db.file.findUnique({
          select: { originalFilename: true },
          where: { slug: previousSlug },
        });

  const previousFileResult =
    previousFileRow === null
      ? Result.succeed(null)
      : decodeRowResult(originalFilenameRowSchema, previousFileRow);

  if (Result.isFailure(previousFileResult)) {
    return Result.fail(previousFileResult.failure);
  }

  const previousFile = previousFileResult.success;

  const createdResult = decodeRowResult(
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

  if (Result.isFailure(createdResult)) {
    return Result.fail(createdResult.failure);
  }

  const created = createdResult.success;

  await db.user.update({
    data: { image: profilePhotoPath(created.slug) },
    where: { id: decodedUser.id },
  });

  return Result.succeed({
    auditEvents: [
      {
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
      },
    ] satisfies AuditInput[],
    fileName: input.fileName,
    fileSlug: created.slug,
    previousFileName: previousFile?.originalFilename ?? null,
  } satisfies SaveProfilePhotoResult);
};

const removeProfilePhotoRecord = async (
  db: DatabaseClient,
  actorId: string
) => {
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

  const decodedUserResult = decodeRowResult(userImageSlugRowSchema, user);

  if (Result.isFailure(decodedUserResult)) {
    return Result.fail(decodedUserResult.failure);
  }

  const decodedUser = decodedUserResult.success;

  if (decodedUser.image === null || decodedUser.image.length === 0) {
    const noPhoto: RemoveProfilePhotoResult = {
      auditEvents: [],
      hadPhoto: false,
      previousFileName: null,
    };

    return Result.succeed(noPhoto);
  }

  const previousSlug = profilePhotoSlugFromImage(decodedUser.image);

  const previousFileRow =
    previousSlug === null
      ? null
      : await db.file.findUnique({
          select: { originalFilename: true },
          where: { slug: previousSlug },
        });

  const previousFileResult =
    previousFileRow === null
      ? Result.succeed(null)
      : decodeRowResult(originalFilenameRowSchema, previousFileRow);

  if (Result.isFailure(previousFileResult)) {
    return Result.fail(previousFileResult.failure);
  }

  const previousFile = previousFileResult.success;

  await db.user.update({
    data: { image: null },
    where: { id: decodedUser.id },
  });

  const photo: RemoveProfilePhotoResult = {
    auditEvents: [
      {
        action: "profile.photo.remove",
        actorId,
        actorRole: "student",
        metadata: {
          fileName: previousFile?.originalFilename ?? null,
        },
        outcome: "done",
        targetId: previousSlug ?? decodedUser.slug,
        targetType: previousSlug === null ? "user" : "file",
      },
    ],
    hadPhoto: true,
    previousFileName: previousFile?.originalFilename ?? null,
  };

  return Result.succeed(photo);
};

const profilePhotoGrantFor = async (
  db: DatabaseClient,
  input: { actorId: string; fileSlug: string }
) => {
  const userId = toBigIntId(input.actorId);

  if (userId === null) {
    return Result.succeed(null);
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
    return Result.succeed(null);
  }

  const decodedFileResult = decodeRowResult(profilePhotoFileRowSchema, file);

  if (Result.isFailure(decodedFileResult)) {
    return Result.fail(decodedFileResult.failure);
  }

  const decodedFile = decodedFileResult.success;

  if (decodedFile.scanStatus === "infected") {
    return Result.succeed(null);
  }

  const ownerRow = await db.user.findFirst({
    select: { id: true },
    where: {
      id: userId,
      image: profilePhotoPath(input.fileSlug),
    },
  });

  if (ownerRow === null) {
    return Result.succeed(null);
  }

  const ownerResult = decodeRowResult(idRowSchema, ownerRow);

  if (Result.isFailure(ownerResult)) {
    return Result.fail(ownerResult.failure);
  }

  return Result.succeed({
    fileName: decodedFile.originalFilename,
    mimeType: decodedFile.mimeType,
    storageKey: decodedFile.storageKey,
  });
};

const createStudentsRepositoryFor = (db: DatabaseClient) =>
  ({
    listStudents: (viewer) =>
      Effect.gen(function* listStudentsEffect() {
        const rows = yield* Effect.tryPromise({
          catch: () => studentDatabaseError("could_not_read_the_students"),
          try: async () =>
            await db.user.findMany({
              orderBy: [{ surname: "asc" }, { givenName: "asc" }],
              select: studentSelect,
              where: baseWhere(viewer),
            }),
        });

        return yield* decode(
          "could_not_read_the_students",
          Result.all(rows.map(toStudent))
        );
      }),

    getStudent: (id, viewer) =>
      Effect.gen(function* getStudentEffect() {
        const row = yield* Effect.tryPromise({
          catch: () => studentDatabaseError("could_not_read_the_student"),
          try: async () =>
            await db.user.findFirst({
              select: studentSelect,
              where: { ...baseWhere(viewer), slug: id },
            }),
        });

        if (row === null) {
          return null;
        }

        return yield* decode("could_not_read_the_student", toDetail(row));
      }),

    listOptions: Effect.gen(function* listOptionsEffect() {
      const [institutionRow, programRows, sectionRows] =
        yield* Effect.tryPromise({
          catch: () => studentDatabaseError("could_not_read_the_form_options"),
          try: async () =>
            await Promise.all([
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
            ]),
        });

      return yield* decode(
        "could_not_read_the_form_options",
        Result.map(
          Result.all({
            institutionId:
              institutionRow === null
                ? Result.succeed("")
                : Result.map(
                    decodeRowResult(institutionSlugRowSchema, institutionRow),
                    (row) => row.slug
                  ),
            programs: Result.all(programRows.map(toProgramOption)),
            sectionCourses: Result.all(sectionRows.map(toSectionCourseOption)),
          }),
          (options) => options satisfies StudentOptions
        )
      );
    }),

    findProgram: (code) =>
      Effect.gen(function* findProgramEffect() {
        const row = yield* Effect.tryPromise({
          catch: () => studentDatabaseError("could_not_read_the_program"),
          try: async () =>
            await db.program.findFirst({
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
            }),
        });

        if (row === null) {
          return null;
        }

        return yield* decode(
          "could_not_read_the_program",
          toProgramOption(row)
        );
      }),

    findSectionCourse: (input) =>
      Effect.gen(function* findSectionCourseEffect() {
        const row = yield* Effect.tryPromise({
          catch: () =>
            studentDatabaseError("could_not_read_the_section_course"),
          try: async () =>
            await db.section.findFirst({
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
            }),
        });

        if (row === null) {
          return null;
        }

        return yield* decode(
          "could_not_read_the_section_course",
          sectionCourseFrom(row, input.courseCode)
        );
      }),

    findActiveStudent: (studentId) =>
      Effect.gen(function* findActiveStudentEffect() {
        const row = yield* Effect.tryPromise({
          catch: () => studentDatabaseError("could_not_read_the_student"),
          try: async () =>
            await db.studentProfile.findFirst({
              select: {
                user: { select: { id: true, slug: true } },
              },
              where: {
                studentId,
                user: { archivedAt: null, role: "student" },
              },
            }),
        });

        if (row === null) {
          return null;
        }

        return yield* decode(
          "could_not_read_the_student",
          Result.map(
            decodeRowResult(activeStudentRowSchema, row),
            (decoded) => ({
              id: decoded.user.slug,
              userId: String(decoded.user.id),
            })
          )
        );
      }),

    findStudentByEmail: (email) =>
      Effect.gen(function* findStudentByEmailEffect() {
        const row = yield* Effect.tryPromise({
          catch: () => studentDatabaseError("could_not_read_the_student"),
          try: async () =>
            await db.user.findFirst({
              select: { slug: true },
              where: {
                email: { equals: email, mode: "insensitive" },
              },
            }),
        });

        if (row === null) {
          return null;
        }

        return yield* decode(
          "could_not_read_the_student",
          Result.map(decodeRowResult(slugRowSchema, row), (decoded) => ({
            id: decoded.slug,
          }))
        );
      }),

    countLivePlacements: (profileId) =>
      Effect.gen(function* countLivePlacementsEffect() {
        const result = yield* Effect.tryPromise({
          catch: () => studentDatabaseError("could_not_read_the_placements"),
          try: async () => {
            const userIdResult = await resolveStudentUserId(db, profileId);

            if (Result.isFailure(userIdResult)) {
              return Result.fail(userIdResult.failure);
            }

            const userId = userIdResult.success;

            if (userId === null) {
              return Result.succeed(0);
            }

            return Result.succeed(
              await db.placement.count({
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
              })
            );
          },
        });

        return yield* decode("could_not_read_the_placements", result);
      }),

    saveStudent: (record: SaveStudentRecord) =>
      Effect.gen(function* saveStudentEffect() {
        const result = yield* Effect.tryPromise({
          catch: saveStudentError("could_not_save_the_student"),
          try: async () =>
            await saveStudentRecord(db, {
              actionCreate: "student.create",
              actionUpdate: "student.update",
              actorId: record.actorId,
              actorRole: record.actorRole,
              fields: record,
              id: record.id,
              metadata: { studentId: record.studentId },
            }),
        });

        return yield* decode("could_not_save_the_student", result);
      }),

    saveImportRows: (input) =>
      Effect.gen(function* saveImportRowsEffect() {
        const results = yield* Effect.tryPromise({
          catch: saveStudentError("could_not_save_the_import_rows"),
          try: async () =>
            await Promise.all(
              input.rows.map(
                async (row) =>
                  await saveImportRow(db, input.actorId, input.actorRole, row)
              )
            ),
        });

        const outcomes = yield* decode(
          "could_not_save_the_import_rows",
          Result.all(results)
        );

        return outcomes.flatMap((outcome) => outcome.auditEvents);
      }),

    selectAccountCandidates: (profileIds) =>
      Effect.gen(function* selectAccountCandidatesEffect() {
        const rows = yield* Effect.tryPromise({
          catch: () => studentDatabaseError("could_not_read_the_students"),
          try: async () =>
            await db.user.findMany({
              select: {
                id: true,
                banned: true,
                status: true,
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
            }),
        });

        const queued = yield* Effect.tryPromise({
          catch: () => studentDatabaseError("could_not_read_the_students"),
          try: async () =>
            await db.job.findMany({
              where: {
                subjectType: "activation",
                subjectId: { in: rows.map((r) => r.id) },
              },
              select: { subjectId: true },
            }),
        });

        const pending = new Set(queued.map((entry) => entry.subjectId));

        return yield* decode(
          "could_not_read_the_students",
          Result.all(
            rows.map((rowInput) =>
              Result.map(
                decodeRowResult(accountCandidateRowSchema, rowInput),
                (row) =>
                  ({
                    email: isPlaceholderEmail(row.email) ? null : row.email,
                    hasAccount:
                      row.accounts.length > 0 ||
                      pending.has(rowInput.id) ||
                      rowInput.banned ||
                      rowInput.status !== "pending_activation",
                    name: fullName(row),
                    profileId: row.slug,
                    programId: row.enrollments[0]?.program.slug ?? "",
                    studentId: row.studentProfile?.studentId ?? "",
                  }) satisfies StudentAccountCandidate
              )
            )
          )
        );
      }),

    createAccounts: (input) =>
      Effect.gen(function* createAccountsEffect() {
        const results = yield* Effect.tryPromise({
          catch: () => studentDatabaseError("could_not_create_the_accounts"),
          try: async () =>
            await Promise.all(
              input.accounts.map(async (account) => {
                const userIdResult = await createAccount(
                  db,
                  input.actorId,
                  input.actorRole,
                  account
                );

                if (Result.isFailure(userIdResult)) {
                  return Result.fail(userIdResult.failure);
                }

                return Result.succeed({
                  auditEvents: userIdResult.success.auditEvents,
                  profileId: account.profileId,
                  userId: userIdResult.success.userId,
                });
              })
            ),
        });

        const outcomes = yield* decode(
          "could_not_create_the_accounts",
          Result.all(results)
        );

        return {
          accounts: outcomes.map((outcome) => ({
            profileId: outcome.profileId,
            userId: outcome.userId,
          })),
          auditEvents: outcomes.flatMap((outcome) => outcome.auditEvents),
        };
      }),

    findProfileByUser: (userId) =>
      Effect.gen(function* findProfileByUserEffect() {
        const numericId = toBigIntId(userId);

        if (numericId === null) {
          return null;
        }

        const row = yield* Effect.tryPromise({
          catch: () => studentDatabaseError("could_not_read_the_student"),
          try: async () =>
            await db.user.findFirst({
              select: { slug: true },
              where: {
                archivedAt: null,
                id: numericId,
                role: "student",
                studentProfile: { isNot: null },
              },
            }),
        });

        if (row === null) {
          return null;
        }

        return yield* decode(
          "could_not_read_the_student",
          Result.map(decodeRowResult(slugRowSchema, row), (decoded) => ({
            id: decoded.slug,
          }))
        );
      }),

    listDataRequests: (profileId) =>
      Effect.gen(function* listDataRequestsEffect() {
        const result = yield* Effect.tryPromise({
          catch: () => studentDatabaseError("could_not_read_the_requests"),
          try: async () => {
            const requesterIdResult = await resolveStudentUserId(db, profileId);

            if (Result.isFailure(requesterIdResult)) {
              return Result.fail(requesterIdResult.failure);
            }

            const requesterId = requesterIdResult.success;

            const rows =
              requesterId === null
                ? []
                : await db.privacyRequest.findMany({
                    orderBy: { createdAt: "desc" },
                    select: privacySelect,
                    where: { requesterId },
                  });

            return Result.all(rows.map(toDataRequest));
          },
        });

        return yield* decode("could_not_read_the_requests", result);
      }),

    createDataRequest: (input: CreateDataRequestInput) =>
      Effect.gen(function* createDataRequestEffect() {
        const result = yield* Effect.tryPromise({
          catch: (cause) => asStudentError(cause, "could_not_save_the_request"),
          try: async () => {
            const requesterIdResult = await resolveStudentUserId(
              db,
              input.profileId
            );

            if (Result.isFailure(requesterIdResult)) {
              return Result.fail(requesterIdResult.failure);
            }

            const requesterId = requesterIdResult.success;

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

            const auditEvents: AuditInput[] = [
              {
                action: "data_request.create",
                actorId: input.actorId,
                actorRole: input.actorRole,
                metadata: { type: input.type },
                outcome: "done",
                targetId: row.slug,
                targetType: "privacy_request",
              },
            ];

            return Result.map(toDataRequest(row), (request) => ({
              auditEvents,
              request,
            }));
          },
        });

        return yield* decode("could_not_save_the_request", result);
      }),

    readProfileSnapshot: (actorId) =>
      Effect.gen(function* readProfileSnapshotEffect() {
        const result = yield* Effect.tryPromise({
          catch: (cause) =>
            asStudentError(cause, "could_not_load_your_profile"),
          try: async () => {
            const numericId = toBigIntId(actorId);

            if (numericId === null) {
              return Result.succeed(null);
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
              return Result.succeed(null);
            }

            const skillRows = await db.skill.findMany({
              orderBy: { name: "asc" },
              select: { name: true, slug: true },
              where: { archivedAt: null },
            });

            return Result.flatMap(
              decodeRowResult(profileSnapshotRowSchema, user),
              (decodedUser) =>
                Result.flatMap(
                  Result.all(
                    skillRows.map((row) =>
                      decodeRowResult(skillOptionRowSchema, row)
                    )
                  ),
                  (catalog) => snapshotOf(decodedUser, catalog)
                )
            );
          },
        });

        return yield* decode("could_not_load_your_profile", result);
      }),

    readImageMaxBytes: Effect.gen(function* readImageMaxBytesEffect() {
      const result = yield* Effect.tryPromise({
        catch: () => studentDatabaseError("could_not_read_the_image_limit"),
        try: async () => {
          const setting = await db.systemSetting.findUnique({
            select: { settingValue: true },
            where: { settingKey: "files.max_size_bytes.image" },
          });

          return setting === null
            ? Result.succeed(parseImageMaxBytes(null))
            : Result.map(
                decodeRowResult(settingValueRowSchema, setting),
                (decoded) => parseImageMaxBytes(decoded.settingValue)
              );
        },
      });

      return yield* decode("could_not_read_the_image_limit", result);
    }),

    saveStudentPersonal: (input: SaveStudentPersonalInput) =>
      Effect.gen(function* saveStudentPersonalEffect() {
        const result = yield* Effect.tryPromise({
          catch: (cause) =>
            asStudentError(cause, "could_not_save_your_personal_information"),
          try: async () => await saveStudentPersonalRecord(db, input),
        });

        return yield* decode(
          "could_not_save_your_personal_information",
          result
        );
      }),

    saveStudentSkills: (input: SaveStudentSkillsInput) =>
      Effect.gen(function* saveStudentSkillsEffect() {
        const result = yield* Effect.tryPromise({
          catch: (cause) => asStudentError(cause, "could_not_save_your_skills"),
          try: async () => await saveStudentSkillsRecord(db, input),
        });

        return yield* decode("could_not_save_your_skills", result);
      }),

    createAccountCorrection: (input: CreateAccountCorrectionInput) =>
      Effect.gen(function* createAccountCorrectionEffect() {
        const result = yield* Effect.tryPromise({
          catch: (cause) =>
            asStudentError(cause, "could_not_save_the_correction_request"),
          try: async () => await createAccountCorrectionRecord(db, input),
        });

        return yield* decode("could_not_save_the_correction_request", result);
      }),

    saveProfilePhoto: (input: SaveProfilePhotoInput) =>
      Effect.gen(function* saveProfilePhotoEffect() {
        const result = yield* Effect.tryPromise({
          catch: (cause) =>
            asStudentError(cause, "could_not_save_the_profile_photo"),
          try: async () => await saveProfilePhotoRecord(db, input),
        });

        return yield* decode("could_not_save_the_profile_photo", result);
      }),

    removeProfilePhoto: (actorId) =>
      Effect.gen(function* removeProfilePhotoEffect() {
        const result = yield* Effect.tryPromise({
          catch: (cause) =>
            asStudentError(cause, "could_not_remove_the_profile_photo"),
          try: async () => await removeProfilePhotoRecord(db, actorId),
        });

        return yield* decode("could_not_remove_the_profile_photo", result);
      }),

    openProfilePhoto: (input) =>
      Effect.gen(function* openProfilePhotoEffect() {
        const result = yield* Effect.tryPromise({
          catch: () => studentDatabaseError("could_not_read_the_profile_photo"),
          try: async () => await profilePhotoGrantFor(db, input),
        });

        return yield* decode("could_not_read_the_profile_photo", result);
      }),
  }) satisfies StudentsRepositoryContract;

const runOnRepository = <A, E>(
  use: (repository: StudentsRepositoryContract) => Effect.Effect<A, E>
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
) =>
  await saveStudentRecord(tx, {
    actionCreate: "student.import_create",
    actionUpdate: "student.import_update",
    actorId,
    actorRole,
    fields: row,
    id: row.existingProfileId,
    metadata: { line: String(row.line) },
  });
