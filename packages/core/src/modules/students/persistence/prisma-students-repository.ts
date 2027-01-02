import { randomUUID } from "node:crypto";

import type {
  Database,
  CollectionRowOf,
  Condition,
  ModelAccessor,
} from "@catalyst-v2/db";
import { and, not, or } from "@catalyst-v2/db";
import type { Contract } from "@catalyst-v2/db/generated8";
import type { AuditInput } from "@core/modules/audit/audit.public";
import type {
  CreateAccountCorrectionInput,
  RemoveProfilePhotoResult,
  SaveProfilePhotoInput,
  SaveProfilePhotoResult,
  SaveStudentPersonalInput,
  SaveStudentPersonalResult,
  SaveStudentSkillsInput,
  SaveStudentSkillsResult,
  ImportBatchOutcome,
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
import { studentEmailChangeVerificationPrefix } from "@core/modules/students/domain/correction-email";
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
  EnrollmentStatus,
  ImportCommitRow,
  ImportSaveRow,
  PlacementState,
  SaveStudentRecord,
  StudentAccountCandidate,
  StudentDetail,
  StudentIdentityCorrection,
  StudentListInput,
  StudentOptions,
  StudentPage,
  StudentRow,
} from "@core/modules/students/domain/students";
import { toBigIntId } from "@core/shared/keys";
import { decodeRowResult, liftRowResult } from "@core/shared/persistence-row";
import type { RowDecodeError } from "@core/shared/persistence-row";
import type { DatabaseClient } from "@core/shared/transaction";
import { withActiveDatabase } from "@core/shared/transaction";
import { Effect, Result, Schema } from "effect";

import {
  accountCandidateRowSchema,
  activeStudentRowSchema,
  activeStudentWithIdRowSchema,
  correctionRowSchema,
  createdCorrectionRowSchema,
  enrollmentStatusRowSchema,
  enrollmentStatusWithStudentRowSchema,
  existingStudentRowSchema,
  idRowSchema,
  idSlugRowSchema,
  institutionSlugRowSchema,
  originalFilenameRowSchema,
  personalUserRowSchema,
  sectionForTermRowSchema,
  termRefRowSchema,
  profilePhotoFileRowSchema,
  profileSnapshotRowSchema,
  programOptionRowSchema,
  programRefRowSchema,
  programRefWithSlugRowSchema,
  resumeFileRowSchema,
  sectionCourseOptionRowSchema,
  settingValueRowSchema,
  skillOptionRowSchema,
  skillRowSchema,
  skillsUserRowSchema,
  slugRowSchema,
  studentEmailRowSchema,
  studentRecordSchema,
  userImageRowSchema,
  userImageSlugRowSchema,
} from "./students-row-schemas";

type StudentsRepositoryContract = typeof StudentsRepository.Service;

type TransactionClient = DatabaseClient;

const PLACEHOLDER_DOMAIN = "@students.invalid";

const isUniqueViolation = (cause: unknown) =>
  cause instanceof Error && "sqlState" in cause && cause.sqlState === "23505";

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

const studentSelect = (q: Database["orm"]["public"]["User"]) =>
  q
    .select(
      "email",
      "extensionName",
      "givenName",
      "id",
      "middleName",
      "slug",
      "status",
      "surname"
    )
    .include("enrollments", (r) =>
      r
        .select("graduationDate", "status", "yearLevel")
        .include("program", (program) => program.select("abbreviation", "slug"))
        .include("section", (section) =>
          section.select("generatedName", "sectionIdentifier", "slug")
        )
        .orderBy([(x) => x.enrolledAt.desc(), (x) => x.id.desc()])
        .limit(1)
    )
    .include("placementsStudent", (r) =>
      r
        .select("status")
        .orderBy([(x) => x.createdAt.desc()])
        .limit(1)
    )
    .include("studentProfile", (r) => r.select("studentId"));

type StudentRecord = CollectionRowOf<ReturnType<typeof studentSelect>>;

const dateOf = (value: string | Date | null) => {
  if (value === null) {
    return null;
  }

  return Schema.is(Schema.String)(value)
    ? new Date(`${value}T00:00:00.000Z`)
    : value;
};

const toStudentSchemaRow = (row: StudentRecord) => ({
  ...row,
  enrollments: row.enrollments.flatMap((enrollment) =>
    enrollment.program === null
      ? []
      : [
          {
            ...enrollment,
            graduationDate: dateOf(enrollment.graduationDate),
          },
        ]
  ),
});

const studentFieldsOf = (
  row: Schema.Schema.Type<typeof studentRecordSchema>
) => {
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
};

const toStudent = (rowInput: StudentRecord) =>
  Result.map(
    decodeRowResult(studentRecordSchema, toStudentSchemaRow(rowInput)),
    studentFieldsOf
  );

const toDetail = (rowInput: StudentRecord) =>
  Result.map(
    decodeRowResult(studentRecordSchema, toStudentSchemaRow(rowInput)),
    (row) => {
      const student = studentFieldsOf(row);
      const [enrollment] = row.enrollments;

      return {
        ...student,
        graduationDate:
          enrollment?.graduationDate?.toISOString().slice(0, 10) ?? null,
        enrollmentStatus: enrollment?.status ?? "enrolled",
        extensionName: row.extensionName ?? "",
        firstName: row.givenName,
        middleName: row.middleName ?? "",
        programId: enrollment?.program.slug ?? "",
        surname: row.surname,
      } satisfies StudentDetail;
    }
  );

type UserPredicate = (
  x: ModelAccessor<Contract, "User", "public">
) => Condition<Contract>;

const studentScopeFor: (
  db: DatabaseClient,
  viewer: StudentViewer
) => Promise<UserPredicate | null> = async (db, viewer) => {
  const userId = toBigIntId(viewer.userId) ?? -1n;

  if (viewer.role === "adviser") {
    const assignments = await db.orm.public.AdviserAssignment.select(
      "programId",
      "sectionId",
      "termId"
    )
      .include("section", (s) => s.select("programId"))
      .where({ adviserId: userId, revokedAt: null, status: "active" })
      .all();

    const enrollmentScopes = assignments.flatMap((assignment) => {
      const programId = assignment.programId ?? assignment.section?.programId;

      if (programId === null || programId === undefined) {
        return [];
      }

      return [
        {
          programId,
          sectionId: assignment.sectionId,
          termId: assignment.termId,
        },
      ];
    });

    return (x) =>
      or(
        x.placementsStudent.some((p) => p.adviserId.eq(userId)),
        x.enrollments.some((e) =>
          enrollmentScopes.length === 0
            ? e.id.eq(-1n)
            : or(
                ...enrollmentScopes.map((scope) =>
                  and(
                    e.programId.eq(scope.programId),
                    e.termId.eq(scope.termId),
                    ...(scope.sectionId === null
                      ? []
                      : [e.sectionId.eq(scope.sectionId)])
                  )
                )
              )
        )
      );
  }

  if (viewer.role === "student") {
    return (x) => x.id.eq(userId);
  }

  if (
    viewer.role === "company_representative" &&
    viewer.companyId !== null &&
    viewer.companyId.length > 0
  ) {
    const { companyId } = viewer;

    return (x) =>
      or(
        x.placementsStudent.some((p) =>
          and(
            p.company.some((c) => c.slug.eq(companyId)),
            p.externalRequestId.eq(null),
            p.source.eq("internal")
          )
        ),
        x.applicationsStudent.some((a) =>
          a.posting.some((p) => p.company.some((c) => c.slug.eq(companyId)))
        )
      );
  }

  return null;
};

const baseWhere: (
  db: DatabaseClient,
  viewer: StudentViewer
) => Promise<UserPredicate> = async (db, viewer) => {
  const scope = await studentScopeFor(db, viewer);

  return (x) =>
    and(
      ...(scope === null ? [] : [scope(x)]),
      x.archivedAt.eq(null),
      x.role.eq("student"),
      x.studentProfile.some()
    );
};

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
  program: { slug: string } | null;
  slug: string;
  term: { slug: string } | null;
  yearLevel: number;
}) => {
  if (rowInput.program === null || rowInput.term === null) {
    throw studentNotFoundError("student_record_not_found");
  }

  return Result.map(
    decodeRowResult(sectionCourseOptionRowSchema, {
      ...rowInput,
      generatedName: rowInput.generatedName,
      program: { slug: rowInput.program.slug },
      slug: rowInput.slug,
      term: { slug: rowInput.term.slug },
    }),
    (row) => ({
      courseCode: "",
      id: row.slug,
      programId: row.program.slug,
      sectionCode: row.generatedName,
      termId: row.term.slug,
      yearLevel: row.yearLevel,
    })
  );
};

const sectionCourseFrom = (
  row: {
    generatedName: string;
    program: { slug: string } | null;
    slug: string;
    term: { slug: string } | null;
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
  const program = await tx.orm.public.Program.where((x) =>
    x.slug.eq(programSlug)
  )
    .select("id", "institutionId")
    .first();

  const section = await tx.orm.public.Section.where((x) =>
    x.slug.eq(sectionSlug)
  )
    .select("id")
    .first();

  const term = await tx.orm.public.AcademicTerm.where((x) =>
    x.slug.eq(termSlug)
  )
    .select("id")
    .first();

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
  yearLevel: number,
  status: EnrollmentStatus,
  date: string | undefined,
  withdrawOtherTerms = true
) => {
  if (withdrawOtherTerms) {
    await tx.orm.public.Enrollment.where((x) =>
      and(
        not(x.termId.eq(refs.termId)),
        x.status.eq("enrolled"),
        x.studentId.eq(userId)
      )
    ).updateAndCount({ endedAt: new Date(), status: "withdrawn" });
  }

  const graduationDate =
    status === "graduated" && date !== undefined ? date : null;

  await tx.orm.public.Enrollment.upsert({
    create: {
      graduationDate,
      endedAt: status === "withdrawn" ? new Date() : null,
      programId: refs.programId,
      sectionId: refs.sectionId,
      slug: randomUUID(),
      status,
      studentId: userId,
      termId: refs.termId,
      yearLevel,
    },
    update: {
      graduationDate,
      endedAt: status === "withdrawn" ? new Date() : null,
      programId: refs.programId,
      sectionId: refs.sectionId,
      status,
      yearLevel,
    },
    conflictOn: ["studentId", "termId"],
  });
};

interface StudentSaveFields {
  graduationDate?: string | undefined;
  email: string;
  extensionName: string;
  firstName: string;
  middleName: string;
  programId: string;
  sectionCourseId: string;
  status: EnrollmentStatus;
  studentId: string;
  surname: string;
  termId: string;
  yearLevel: number;
}

const sectionCorrectionAudit = async (
  tx: TransactionClient,
  input: {
    actorId: string;
    actorRole: string;
    previousSection: string;
    sectionCourseId: string;
    slug: string;
    studentId: string;
  }
) => {
  const row = await tx.orm.public.Section.where((x) =>
    x.slug.eq(input.sectionCourseId)
  )
    .select("generatedName")
    .first();

  const sectionTo = row?.generatedName ?? "";

  if (
    input.previousSection === sectionTo &&
    input.previousSection.length === 0
  ) {
    return null;
  }

  if (input.previousSection === sectionTo) {
    return null;
  }

  return {
    action: "student.section_correction",
    actorId: input.actorId,
    actorRole: input.actorRole,
    metadata: {
      sectionFrom: input.previousSection,
      sectionTo,
      studentId: input.studentId,
    },
    outcome: "done",
    targetId: input.slug,
    targetType: "user",
  } satisfies AuditInput;
};

const updateStudentRecord = async (
  tx: TransactionClient,
  input: {
    actorId: string;
    actorRole: string;
    fields: StudentSaveFields;
    id: string;
    identityCorrection?: StudentIdentityCorrection | undefined;
    name: string;
    refs: EnrollmentRefs;
    trimmedEmail: string;
  }
) => {
  const { fields, refs } = input;

  const existing = await tx.orm.public.User.where((x) =>
    and(x.archivedAt.eq(null), x.role.eq("student"), x.slug.eq(input.id))
  )
    .select("email", "id", "slug")
    .first();

  if (existing === null) {
    throw new Error("Student not found.");
  }

  const decodedExisting = decodeRowResult(existingStudentRowSchema, existing);

  if (Result.isFailure(decodedExisting)) {
    return Result.fail(decodedExisting.failure);
  }

  const { id: userId, slug } = decodedExisting.success;

  const previousEnrollment = await tx.orm.public.Enrollment.where((x) =>
    x.studentId.eq(userId)
  )
    .include("section", (r) => r.select("generatedName"))
    .orderBy([(x) => x.enrolledAt.desc()])
    .first();

  const nextEmail = trimmedEmailOr(input.trimmedEmail, existing.email);

  const emailChanged =
    nextEmail.trim().toLowerCase() !== existing.email.trim().toLowerCase();

  const userUpdate = {
    email: nextEmail,
    extensionName: fields.extensionName.trim() || null,
    givenName: fields.firstName.trim(),
    institutionId: refs.institutionId,
    middleName: fields.middleName.trim() || null,
    name: input.name,
    surname: fields.surname.trim(),
  };

  await tx.orm.public.User.where((x) => x.id.eq(userId)).updateFirst(
    emailChanged ? { ...userUpdate, emailVerified: false } : userUpdate
  );
  await tx.orm.public.StudentProfile.upsert({
    create: { studentId: fields.studentId, userId },
    update: { studentId: fields.studentId },
    conflictOn: ["userId"],
  });

  if (emailChanged) {
    const verificationPrefix = `${studentEmailChangeVerificationPrefix}${String(userId)}:`;

    await tx.orm.public.Session.where((x) =>
      or(x.impersonatedById.eq(userId), x.userId.eq(userId))
    ).deleteAndCount();
    await tx.orm.public.Verification.where((x) =>
      x.value.like(`${verificationPrefix}%`)
    ).deleteAndCount();

    if (input.identityCorrection?.emailVerification) {
      await tx.orm.public.Verification.create(
        input.identityCorrection.emailVerification
      );
    }
  }

  await upsertEnrollment(
    tx,
    userId,
    refs,
    fields.yearLevel,
    fields.status,
    fields.graduationDate
  );

  const auditEvents: AuditInput[] = [];
  const correction = input.identityCorrection;

  if (correction && correction.changes.length > 0) {
    const changes = Object.fromEntries(
      correction.changes.map((change) => [
        change.field,
        { from: change.from, to: change.to },
      ])
    );

    const previousValues = Object.fromEntries(
      correction.changes.map((change) => [change.field, change.from])
    );

    auditEvents.push({
      action: "student.identity_correction",
      actorId: input.actorId,
      actorRole: input.actorRole,
      metadata: {
        changes,
        fields: correction.changes.map((change) => change.field),
        source: correction.source,
      },
      outcome: "done",
      previousValues,
      reason: correction.reason,
      targetId: slug,
      targetType: "user",
    });
  }

  if (previousEnrollment !== null) {
    const sectionCorrection = await sectionCorrectionAudit(tx, {
      actorId: input.actorId,
      actorRole: input.actorRole,
      previousSection: previousEnrollment.section?.generatedName ?? "",
      sectionCourseId: fields.sectionCourseId,
      slug,
      studentId: fields.studentId,
    });

    if (sectionCorrection !== null) {
      auditEvents.push(sectionCorrection);
    }
  }

  return Result.succeed(auditEvents);
};

const saveStudentRecord = async (
  tx: TransactionClient,
  input: {
    actionCreate: string;
    actionUpdate: string;
    actorId: string;
    actorRole: string;
    fields: StudentSaveFields;
    id: string | null;
    identityCorrection?: StudentIdentityCorrection | undefined;
    metadata: Record<string, string>;
  }
) => {
  const { fields } = input;
  const auditEvents: AuditInput[] = [];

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
  let slug: string;

  if (input.id !== null && input.id.length > 0) {
    const correction = await updateStudentRecord(tx, {
      actorId: input.actorId,
      actorRole: input.actorRole,
      fields,
      id: input.id,
      identityCorrection: input.identityCorrection,
      name,
      refs,
      trimmedEmail,
    });

    if (Result.isFailure(correction)) {
      return Result.fail(correction.failure);
    }

    slug = input.id;

    auditEvents.push(...correction.success);
  } else {
    const created = await tx.orm.public.User.select("id", "slug").create({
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
    });

    const decodedCreated = decodeRowResult(idSlugRowSchema, created);

    if (Result.isFailure(decodedCreated)) {
      return Result.fail(decodedCreated.failure);
    }

    const { id: createdUserId, slug: createdSlug } = decodedCreated.success;
    slug = createdSlug;
    await tx.orm.public.StudentProfile.create({
      studentId: fields.studentId,
      userId: createdUserId,
    });
    await upsertEnrollment(
      tx,
      createdUserId,
      refs,
      fields.yearLevel,
      fields.status,
      fields.graduationDate
    );
  }

  auditEvents.unshift({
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

  return Result.succeed({
    auditEvents: auditEvents satisfies AuditInput[],
    id: slug,
  });
};

const resolveStudentUserId = async (db: DatabaseClient, slug: string) => {
  const user = await db.orm.public.User.where((x) =>
    and(x.archivedAt.eq(null), x.role.eq("student"), x.slug.eq(slug))
  )
    .select("id")
    .first();

  return user === null
    ? Result.succeed(null)
    : Result.map(decodeRowResult(idRowSchema, user), (decoded) => decoded.id);
};

const asStudentError = (cause: unknown, reason: StudentDatabaseReason) =>
  isStudentError(cause) ? cause : studentDatabaseError(reason, cause);

const decode = <A>(
  reason: StudentDatabaseReason,
  result: Result.Result<A, RowDecodeError>
) => liftRowResult(result, (cause) => asStudentError(cause, reason));

const dateOnlyOf = (date: Date) => date.toISOString().slice(0, 10);

const jsonTextRecord = (value: Schema.JsonObject | null) => {
  if (value === null) {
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
  previousValues: Schema.JsonObject | null;
  proposedChanges: Schema.JsonObject;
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

const parseImageMaxBytes = (value: string | number | null) => {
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

const profileSnapshotSelect = (q: Database["orm"]["public"]["User"]) =>
  q
    .select(
      "address",
      "birthday",
      "email",
      "extensionName",
      "sex",
      "givenName",
      "image",
      "middleName",
      "phoneNumber",
      "postalCode",
      "slug",
      "surname"
    )
    .include("accountCorrectionRequestsTargetUser", (r) =>
      r
        .select(
          "createdAt",
          "previousValues",
          "proposedChanges",
          "reason",
          "reviewReason",
          "reviewedAt",
          "slug",
          "status"
        )
        .orderBy([(x) => x.createdAt.desc()])
    )
    .include("enrollments", (r) =>
      r
        .select("status", "yearLevel")
        .include("program", (program) =>
          program
            .select("abbreviation", "name", "requiredHoursDefault")
            .include("institution", (institution) => institution.select("name"))
        )
        .include("section", (section) => section.select("generatedName"))
        .include("term", (term) => term.select("name", "status"))
        .orderBy([(x) => x.enrolledAt.desc()])
        .limit(1)
    )
    .include("placementsStudent", (r) =>
      r
        .select("requiredHoursSnapshot", "status")
        .include("adviser", (adviser) => adviser.select("name"))
        .include("company", (company) => company.select("registeredName"))
        .orderBy([(x) => x.createdAt.desc()])
        .limit(1)
    )
    .include("studentProfile", (r) =>
      r
        .select("bio", "preferredLocations", "studentId")
        .include("resumeFile", (resumeFile) =>
          resumeFile.select(
            "createdAt",
            "originalFilename",
            "sizeBytes",
            "slug"
          )
        )
    )
    .include("studentSkills", (studentSkills) =>
      studentSkills.include("skill", (skill) =>
        skill.select("archivedAt", "name", "slug")
      )
    );

type ProfileSnapshotRecord = CollectionRowOf<
  ReturnType<typeof profileSnapshotSelect>
>;

const toProfileSnapshotSchemaRow = (row: ProfileSnapshotRecord) => ({
  ...row,
  birthday: dateOf(row.birthday),
  enrollments: row.enrollments.flatMap((enrollment) =>
    enrollment.program === null ||
    enrollment.program.institution === null ||
    enrollment.term === null
      ? []
      : [enrollment]
  ),
  placementsStudent: row.placementsStudent.flatMap((placement) =>
    placement.company === null ? [] : [placement]
  ),
  studentSkills: row.studentSkills.flatMap((skillRow) =>
    skillRow.skill === null
      ? []
      : [
          {
            ...skillRow,
            skill: {
              ...skillRow.skill,
              archivedAt: dateOf(skillRow.skill.archivedAt),
            },
          },
        ]
  ),
});

const snapshotOf = (
  userInput: Schema.Schema.Type<typeof profileSnapshotRowSchema>,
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
            sex: user.sex,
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
  birthday?: string;
  sex?: string;
}

const initialIdentity = (
  user: { birthday: string | null; sex: string | null },
  input: SaveStudentPersonalInput
) => {
  const data: InitialIdentity = {};

  if (user.birthday === null && input.birthday !== undefined) {
    data.birthday = input.birthday;
  }

  if ((user.sex ?? "").trim() === "" && input.sex !== undefined) {
    data.sex = input.sex;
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

  const user = await db.orm.public.User.where((x) =>
    and(x.archivedAt.eq(null), x.id.eq(userId), x.role.eq("student"))
  )
    .select(
      "address",
      "birthday",
      "sex",
      "id",
      "phoneNumber",
      "postalCode",
      "slug"
    )
    .include("studentProfile", (r) => r.select("bio", "id"))
    .first();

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

  const profile = decodedUser.studentProfile;
  const identity = initialIdentity(user, input);

  const changes = [
    identity.birthday === undefined
      ? null
      : profileChangeOf("Birthday", null, identity.birthday.slice(0, 10)),
    identity.sex === undefined
      ? null
      : profileChangeOf("Sex", null, identity.sex),
    profileChangeOf("Phone number", decodedUser.phoneNumber, input.phoneNumber),
    profileChangeOf("Address", decodedUser.address, input.address),
    profileChangeOf("Postal code", decodedUser.postalCode, input.postalCode),
    input.bio === undefined
      ? null
      : profileChangeOf("Bio", profile.bio, input.bio),
  ].flatMap((change) => (change === null ? [] : [change]));

  if (changes.length > 0) {
    await db.orm.public.User.where((x) =>
      and(
        x.id.eq(decodedUser.id),
        x.birthday.eq(user.birthday),
        x.sex.eq(user.sex)
      )
    ).updateFirst({
      address: input.address,
      birthday: identity.birthday ?? user.birthday,
      sex: identity.sex ?? user.sex,
      phoneNumber: input.phoneNumber,
      postalCode: input.postalCode,
    });

    if (input.bio !== undefined) {
      await db.orm.public.StudentProfile.where((x) =>
        x.id.eq(profile.id)
      ).updateFirst({ bio: input.bio });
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

  const user = await db.orm.public.User.where((x) =>
    and(x.archivedAt.eq(null), x.id.eq(userId), x.role.eq("student"))
  )
    .select("id", "slug")
    .include("studentProfile", (r) => r.select("id", "preferredLocations"))
    .include("studentSkills", (r) =>
      r
        .select("id", "skillId")
        .include("skill", (skill) => skill.select("name", "slug"))
    )
    .first();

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
  const rows = await db.orm.public.Skill.where((x) =>
    and(x.archivedAt.eq(null), x.slug.in([...skillSlugs]))
  )
    .select("id", "name", "slug")
    .all();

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
    await db.orm.public.StudentSkill.where((x) =>
      x.id.in(plan.removeIds)
    ).deleteAndCount();
  }

  const createRows = plan.createSkillIds.map((skillId) => ({
    skillId,
    studentId: target.userId,
  }));

  if (createRows.length > 0) {
    await db.orm.public.StudentSkill.createAll(createRows, {
      onConflict: "skip",
    });
  }

  if (plan.preferredChanged) {
    await db.orm.public.StudentProfile.where((x) =>
      x.id.eq(target.profileId)
    ).updateFirst({ preferredLocations: input.preferredLocations ?? null });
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

  const user = await db.orm.public.User.where((x) =>
    and(x.archivedAt.eq(null), x.id.eq(userId), x.role.eq("student"))
  )
    .select("id")
    .first();

  if (user === null) {
    throw studentNotFoundError("student_record_not_found");
  }

  const decodedUserResult = decodeRowResult(idRowSchema, user);

  if (Result.isFailure(decodedUserResult)) {
    return Result.fail(decodedUserResult.failure);
  }

  const decodedUser = decodedUserResult.success;

  const adminRow = await db.orm.public.User.where((x) =>
    and(x.archivedAt.eq(null), x.role.eq("admin"), x.status.eq("active"))
  )
    .select("id")
    .orderBy([(x) => x.id.asc()])
    .first();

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
    await db.orm.public.AccountCorrectionRequest.select(
      "createdAt",
      "id",
      "previousValues",
      "proposedChanges",
      "reason",
      "reviewReason",
      "reviewedAt",
      "slug",
      "status"
    ).create({
      previousValues: input.previousValues,
      proposedChanges: input.proposedChanges,
      reason: input.reason,
      recordVersion: input.recordVersion,
      requesterId: decodedUser.id,
      reviewerId: admin?.id ?? null,
      slug: `account-correction-${randomUUID()}`,
      status: "pending",
      targetUserId: decodedUser.id,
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
      await db.orm.public.CommunicationThread.select("slug").create({
        createdById: decodedUser.id,
        slug: `inbox-${randomUUID()}`,
        status: "open",
        subjectId: createdRow.id,
        subjectSlug: createdRow.slug,
        subjectType: "account_correction",
        threadParticipants: (r) =>
          r.create([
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
          ]),
        title: "Account correction",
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

  const user = await db.orm.public.User.where((x) =>
    and(x.archivedAt.eq(null), x.id.eq(userId), x.role.eq("student"))
  )
    .select("id", "image")
    .first();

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
      : await db.orm.public.File.where((x) => x.slug.eq(previousSlug))
          .select("originalFilename")
          .first();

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
    await db.orm.public.File.select("slug").create({
      mimeType: input.mimeType,
      originalFilename: input.fileName,
      scanStatus: "pending",
      sizeBytes: BigInt(input.sizeBytes),
      slug: randomUUID(),
      storageKey: input.storageKey,
      uploadedById: decodedUser.id,
      visibility: "private",
    })
  );

  if (Result.isFailure(createdResult)) {
    return Result.fail(createdResult.failure);
  }

  const created = createdResult.success;

  await db.orm.public.User.where((x) => x.id.eq(decodedUser.id)).updateFirst({
    image: profilePhotoPath(created.slug),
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

  const user = await db.orm.public.User.where((x) =>
    and(x.archivedAt.eq(null), x.id.eq(userId), x.role.eq("student"))
  )
    .select("id", "image", "slug")
    .first();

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
      : await db.orm.public.File.where((x) => x.slug.eq(previousSlug))
          .select("originalFilename")
          .first();

  const previousFileResult =
    previousFileRow === null
      ? Result.succeed(null)
      : decodeRowResult(originalFilenameRowSchema, previousFileRow);

  if (Result.isFailure(previousFileResult)) {
    return Result.fail(previousFileResult.failure);
  }

  const previousFile = previousFileResult.success;

  await db.orm.public.User.where((x) => x.id.eq(decodedUser.id)).updateFirst({
    image: null,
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

  const file = await db.orm.public.File.where((x) =>
    and(x.slug.eq(input.fileSlug), x.uploadedById.eq(userId))
  )
    .select("mimeType", "originalFilename", "scanStatus", "storageKey")
    .first();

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

  const ownerRow = await db.orm.public.User.where((x) =>
    and(x.id.eq(userId), x.image.eq(profilePhotoPath(input.fileSlug)))
  )
    .select("id")
    .first();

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

const escapeLikeValue = (value: string) =>
  value.replaceAll(/[\\%_]/gu, (character) => `\\${character}`);

const searchPatternOf = (search: string) =>
  `%${escapeLikeValue(search.trim())}%`;

const createStudentsRepositoryFor = (db: DatabaseClient) =>
  ({
    missingDates: Effect.tryPromise({
      catch: (cause) =>
        studentDatabaseError("could_not_read_the_students", cause),
      try: async () => {
        const rows = await db.orm.public.Enrollment.where((x) =>
          and(x.status.eq("graduated"), x.graduationDate.eq(null))
        )
          .select("slug")
          .include("student", (student) => student.select("name", "email"))
          .include("term", (term) => term.select("name"))
          .orderBy([(x) => x.id.asc()])
          .limit(100)
          .all();

        return rows.flatMap((row) =>
          row.student === null || row.term === null
            ? []
            : [
                {
                  slug: String(row.slug),
                  student: {
                    email: String(row.student.email),
                    name: String(row.student.name),
                  },
                  term: { name: String(row.term.name) },
                },
              ]
        );
      },
    }),
    verifyDate: (slug, date) =>
      Effect.tryPromise({
        catch: (cause) =>
          studentDatabaseError("could_not_save_the_student", cause),
        try: async () => {
          const where = {
            slug,
            status: "graduated" as const,
            graduationDate: null,
          };

          const row = await db.orm.public.Enrollment.where(where)
            .include("student", (r) => r.select("name"))
            .first();

          if (!row) {
            return null;
          }

          const updated = await db.orm.public.Enrollment.where(
            where
          ).updateAndCount({
            graduationDate: date.toISOString().slice(0, 10),
          });

          return updated === 1 && row.student !== null
            ? String(row.student.name)
            : null;
        },
      }),
    listStudents: (viewer) =>
      Effect.gen(function* listStudentsEffect() {
        const rows = yield* Effect.tryPromise({
          catch: () => studentDatabaseError("could_not_read_the_students"),
          try: async () =>
            await db.orm.public.User.where(await baseWhere(db, viewer))
              .with(studentSelect)
              .orderBy([(x) => x.surname.asc(), (x) => x.givenName.asc()])
              .all(),
        });

        return yield* decode(
          "could_not_read_the_students",
          Result.all(rows.map(toStudent))
        );
      }),

    listStudentsPage: (viewer, input: StudentListInput) =>
      Effect.gen(function* listStudentsPageEffect() {
        const search = input.search.trim();

        const pageResult = yield* Effect.tryPromise({
          catch: () => studentDatabaseError("could_not_read_the_students"),
          try: async () => {
            const pattern = searchPatternOf(search);

            const scoped = db.orm.public.User.where(
              await baseWhere(db, viewer)
            ).with(
              (q) =>
                search.length > 0 &&
                q.where((user, { fns }) => {
                  const nameText =
                    fns.raw`btrim(concat_ws(' ', nullif(btrim(${user.givenName}), ''), nullif(btrim(${user.middleName}), ''), nullif(btrim(${user.surname}), ''), nullif(btrim(${user.extensionName}), '')))`.returns(
                      "pg/text@1"
                    );

                  const latestEnrollmentMatch = fns.raw`coalesce(
                        (
                          select case
                            when program.abbreviation ilike ${pattern}
                              or coalesce(section.generated_name, 'Not assigned') ilike ${pattern}
                            then 1 else 0 end
                          from public.enrollments enrollment
                          join public.programs program on program.id = enrollment.program_id
                          left join public.sections section on section.id = enrollment.section_id
                          where enrollment.student_id = ${user.id}
                          order by enrollment.enrolled_at desc, enrollment.id desc
                          limit 1
                        ),
                        case when 'Not assigned' ilike ${pattern} then 1 else 0 end
                      ) = 1`.returns("pg/bool@1");

                  return or(
                    fns.ilike(nameText, pattern),
                    user.studentProfile.some((profile) =>
                      profile.studentId.ilike(pattern)
                    ),
                    and(
                      not(user.email.like(`%${PLACEHOLDER_DOMAIN}`)),
                      user.email.ilike(pattern)
                    ),
                    latestEnrollmentMatch
                  );
                })
            );

            const counted = await scoped.aggregate((aggregate) => ({
              total: aggregate.count(),
            }));

            const { total } = counted;
            const pageCount = Math.max(1, Math.ceil(total / input.size));
            const page = Math.min(input.page, pageCount);

            const rows =
              total === 0
                ? []
                : await scoped
                    .with(studentSelect)
                    .orderBy([
                      (user) => user.surname.asc(),
                      (user) => user.givenName.asc(),
                      (user) => user.id.asc(),
                    ])
                    .offset((page - 1) * input.size)
                    .limit(input.size)
                    .all();

            return {
              page,
              pageCount,
              rows,
              size: input.size,
              total,
            } satisfies {
              page: number;
              pageCount: number;
              rows: StudentRecord[];
              size: number;
              total: number;
            };
          },
        });

        const decoded = yield* decode(
          "could_not_read_the_students",
          Result.all(pageResult.rows.map(toStudent))
        );

        return {
          page: pageResult.page,
          pageCount: pageResult.pageCount,
          rows: decoded,
          size: pageResult.size,
          total: pageResult.total,
        } satisfies StudentPage;
      }),

    getStudent: (id, viewer) =>
      Effect.gen(function* getStudentEffect() {
        const row = yield* Effect.tryPromise({
          catch: () => studentDatabaseError("could_not_read_the_student"),
          try: async () =>
            await db.orm.public.User.where(await baseWhere(db, viewer))
              .where((x) => x.slug.eq(id))
              .with(studentSelect)
              .first(),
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
              db.orm.public.Institution.where((x) => x.archivedAt.eq(null))
                .select("slug")
                .orderBy([(x) => x.name.asc()])
                .first(),
              db.orm.public.Program.where((x) => x.archivedAt.eq(null))
                .select("abbreviation", "name", "ojtStartYear", "slug")
                .orderBy([(x) => x.abbreviation.asc()])
                .all(),
              db.orm.public.Section.where((x) =>
                and(
                  x.archivedAt.eq(null),
                  x.status.eq("active"),
                  x.term.some((r) => r.archivedAt.eq(null))
                )
              )
                .select("generatedName", "slug", "yearLevel")
                .include("program", (r) => r.select("slug"))
                .include("term", (r) => r.select("slug"))
                .all(),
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
            await db.orm.public.Program.where((x) =>
              and(
                or(x.abbreviation.eq(code.trim()), x.slug.eq(code.trim())),
                x.archivedAt.eq(null)
              )
            )
              .select("abbreviation", "name", "ojtStartYear", "slug")
              .first(),
        });

        if (row === null) {
          return null;
        }

        return yield* decode(
          "could_not_read_the_program",
          toProgramOption(row)
        );
      }),

    findPrograms: (codes) =>
      Effect.gen(function* findProgramsEffect() {
        const unique = [...new Set(codes.map((code) => code.trim()))].filter(
          (code) => code.length > 0
        );

        if (unique.length === 0) {
          return [];
        }

        const rows = yield* Effect.tryPromise({
          catch: () => studentDatabaseError("could_not_read_the_program"),
          try: async () =>
            await db.orm.public.Program.where((x) =>
              and(
                x.archivedAt.eq(null),
                or(
                  ...unique.flatMap((code) => [
                    x.abbreviation.eq(code),
                    x.slug.eq(code),
                  ])
                )
              )
            )
              .select("abbreviation", "name", "ojtStartYear", "slug")
              .all(),
        });

        const decoded = yield* decode(
          "could_not_read_the_program",
          Result.all(rows.map(toProgramOption))
        );

        return unique.flatMap((code) => {
          const index = rows.findIndex(
            (row) => row.abbreviation === code || row.slug === code
          );
          const program = decoded[index];

          return index === -1 || program === undefined
            ? []
            : [{ code, program }];
        });
      }),

    findSectionCourse: (input) =>
      Effect.gen(function* findSectionCourseEffect() {
        const row = yield* Effect.tryPromise({
          catch: () =>
            studentDatabaseError("could_not_read_the_section_course"),
          try: async () =>
            await db.orm.public.Section.where((x) =>
              and(
                or(
                  x.generatedName.eq(input.sectionCode.trim()),
                  x.sectionIdentifier.eq(input.sectionCode.trim())
                ),
                x.archivedAt.eq(null),
                x.program.some((r) => r.slug.eq(input.programId)),
                x.status.eq("active"),
                x.term.some((r) => r.archivedAt.eq(null))
              )
            )
              .select("generatedName", "slug", "yearLevel")
              .include("program", (r) => r.select("slug"))
              .include("term", (r) => r.select("slug"))
              .first(),
        });

        if (row === null) {
          return null;
        }

        return yield* decode(
          "could_not_read_the_section_course",
          sectionCourseFrom(row, input.courseCode)
        );
      }),

    findTerm: (code) =>
      Effect.gen(function* findTermEffect() {
        const row = yield* Effect.tryPromise({
          catch: () => studentDatabaseError("could_not_read_the_program"),
          try: async () =>
            await db.orm.public.AcademicTerm.where((x) =>
              and(
                x.archivedAt.eq(null),
                or(x.code.eq(code.trim()), x.slug.eq(code.trim()))
              )
            )
              .select("code", "slug")
              .first(),
        });

        if (row === null) {
          return null;
        }

        return yield* decode(
          "could_not_read_the_program",
          decodeRowResult(termRefRowSchema, row)
        );
      }),

    findSectionForTerm: (input) =>
      Effect.gen(function* findSectionForTermEffect() {
        const row = yield* Effect.tryPromise({
          catch: () =>
            studentDatabaseError("could_not_read_the_section_course"),
          try: async () =>
            await db.orm.public.Section.where((x) =>
              and(
                x.archivedAt.eq(null),
                x.program.some((r) => r.slug.eq(input.programSlug)),
                x.status.eq("active"),
                x.term.some((r) =>
                  and(r.archivedAt.eq(null), r.slug.eq(input.termSlug))
                ),
                x.yearLevel.eq(input.yearLevel),
                or(
                  x.generatedName.eq(input.sectionName),
                  x.sectionIdentifier.eq(input.sectionName)
                )
              )
            )
              .select("generatedName", "sectionIdentifier", "slug", "yearLevel")
              .include("program", (r) => r.select("slug"))
              .include("term", (r) => r.select("slug"))
              .first(),
        });

        if (row === null) {
          return null;
        }

        return yield* decode(
          "could_not_read_the_section_course",
          Result.map(
            decodeRowResult(sectionForTermRowSchema, row),
            (decoded) => ({
              generatedName: decoded.generatedName,
              id: decoded.slug,
              programId: decoded.program.slug,
              sectionIdentifier: decoded.sectionIdentifier,
              termId: decoded.term.slug,
              yearLevel: decoded.yearLevel,
            })
          )
        );
      }),

    findSectionsForTermBatch: (inputs) =>
      Effect.gen(function* findSectionsForTermBatchEffect() {
        if (inputs.length === 0) {
          return [];
        }

        const termSlugs = [...new Set(inputs.map((input) => input.termSlug))];
        const programSlugs = [
          ...new Set(inputs.map((input) => input.programSlug)),
        ];
        const yearLevels = [...new Set(inputs.map((input) => input.yearLevel))];

        const rows = yield* Effect.tryPromise({
          catch: () =>
            studentDatabaseError("could_not_read_the_section_course"),
          try: async () =>
            await db.orm.public.Section.where((x) =>
              and(
                x.archivedAt.eq(null),
                x.status.eq("active"),
                x.program.some((r) => r.slug.in(programSlugs)),
                x.term.some((r) =>
                  and(r.archivedAt.eq(null), r.slug.in(termSlugs))
                ),
                x.yearLevel.in(yearLevels)
              )
            )
              .select("generatedName", "sectionIdentifier", "slug", "yearLevel")
              .include("program", (r) => r.select("slug"))
              .include("term", (r) => r.select("slug"))
              .all(),
        });

        const decoded = yield* decode(
          "could_not_read_the_section_course",
          Result.all(
            rows.map((row) =>
              Result.map(
                decodeRowResult(sectionForTermRowSchema, row),
                (item) => ({
                  generatedName: item.generatedName,
                  id: item.slug,
                  programId: item.program.slug,
                  sectionIdentifier: item.sectionIdentifier,
                  termId: item.term.slug,
                  yearLevel: item.yearLevel,
                })
              )
            )
          )
        );

        return inputs.map(
          (input) =>
            decoded.find(
              (section) =>
                section.programId === input.programSlug &&
                section.termId === input.termSlug &&
                section.yearLevel === input.yearLevel &&
                (section.generatedName === input.sectionName ||
                  section.sectionIdentifier === input.sectionName)
            ) ?? null
        );
      }),

    canGraduate: (input) =>
      Effect.tryPromise({
        catch: () => studentDatabaseError("could_not_read_the_placements"),
        try: async () => {
          const program = await db.orm.public.Program.where((x) =>
            x.slug.eq(input.programId)
          )
            .select("id", "requiredHoursDefault")
            .include("cohortSettings", (c) =>
              c
                .where((x) => x.term.some((t) => t.slug.eq(input.termId)))
                .select("requiredHours")
            )
            .first();

          if (program === null) {
            return false;
          }

          const required =
            (program.cohortSettings[0]?.requiredHours ??
              program.requiredHoursDefault) !== 0;

          if (input.profileId === null) {
            return !required;
          }

          const profileSlug = input.profileId;

          const student = await db.orm.public.User.where((x) =>
            and(
              x.slug.eq(profileSlug),
              x.role.eq("student"),
              x.archivedAt.eq(null)
            )
          )
            .include("placementsStudent", (r) =>
              r
                .where((x) =>
                  and(
                    x.requiredHoursSnapshot.gt(0),
                    not(x.status.in(["cancelled", "terminated"]))
                  )
                )
                .select(
                  "status",
                  "completedAt",
                  "officialCompletionDate",
                  "programId"
                )
            )
            .first();

          if (student === null) {
            return false;
          }

          const placements = student.placementsStudent;

          return (
            placements.every(
              (row) =>
                row.status === "completed" &&
                row.completedAt !== null &&
                row.officialCompletionDate !== null
            ) &&
            (!required ||
              placements.some((row) => row.programId === program.id))
          );
        },
      }),
    canGraduateBatch: (inputs) =>
      Effect.gen(function* canGraduateBatchEffect() {
        if (inputs.length === 0) {
          return [];
        }

        const programSlugs = [
          ...new Set(inputs.map((input) => input.programId)),
        ];
        const termSlugs = [...new Set(inputs.map((input) => input.termId))];
        const profileSlugs = [
          ...new Set(
            inputs.flatMap((input) =>
              input.profileId === null ? [] : [input.profileId]
            )
          ),
        ];

        const { programs, cohortRows, students } = yield* Effect.tryPromise({
          catch: () => studentDatabaseError("could_not_read_the_placements"),
          try: async () => {
            const [programRows, cohortSettings, studentRows] =
              await Promise.all([
                db.orm.public.Program.where((x) => x.slug.in(programSlugs))
                  .select("id", "requiredHoursDefault", "slug")
                  .all(),
                db.orm.public.ProgramCohortSettings.where((x) =>
                  and(
                    x.program.some((r) => r.slug.in(programSlugs)),
                    x.term.some((r) => r.slug.in(termSlugs))
                  )
                )
                  .select("requiredHours")
                  .include("program", (r) => r.select("slug"))
                  .include("term", (r) => r.select("slug"))
                  .all(),
                profileSlugs.length === 0
                  ? Promise.resolve([])
                  : await db.orm.public.User.where((x) =>
                      and(
                        x.archivedAt.eq(null),
                        x.role.eq("student"),
                        x.slug.in(profileSlugs)
                      )
                    )
                      .select("slug")
                      .include("placementsStudent", (r) =>
                        r
                          .where((x) =>
                            and(
                              x.requiredHoursSnapshot.gt(0),
                              not(x.status.in(["cancelled", "terminated"]))
                            )
                          )
                          .select(
                            "status",
                            "completedAt",
                            "officialCompletionDate",
                            "programId"
                          )
                      )
                      .all(),
              ]);

            return {
              cohortRows: cohortSettings,
              programs: programRows,
              students: studentRows,
            };
          },
        });

        const programBySlug = new Map<string, (typeof programs)[number]>(
          programs.map((program) => [String(program.slug), program])
        );
        const studentBySlug = new Map<string, (typeof students)[number]>(
          students.map((student) => [String(student.slug), student])
        );

        return inputs.map((input) => {
          const program = programBySlug.get(input.programId);

          if (program === undefined) {
            return false;
          }

          const setting = cohortRows.find(
            (row) =>
              row.program?.slug === input.programId &&
              row.term?.slug === input.termId
          );
          const required =
            (setting?.requiredHours ?? program.requiredHoursDefault) !== 0;

          if (input.profileId === null) {
            return !required;
          }

          const student = studentBySlug.get(input.profileId);

          if (student === undefined) {
            return false;
          }

          const placements = student.placementsStudent;

          return (
            placements.every(
              (row) =>
                row.status === "completed" &&
                row.completedAt !== null &&
                row.officialCompletionDate !== null
            ) &&
            (!required ||
              placements.some((row) => row.programId === program.id))
          );
        });
      }),

    findEnrollmentInTerm: (input) =>
      Effect.gen(function* findEnrollmentInTermEffect() {
        const userIdResult = yield* Effect.tryPromise({
          catch: () => studentDatabaseError("could_not_read_the_student"),
          try: async () => await resolveStudentUserId(db, input.profileId),
        });

        const userId = yield* decode(
          "could_not_read_the_student",
          userIdResult
        );

        if (userId === null) {
          return null;
        }

        const row = yield* Effect.tryPromise({
          catch: () => studentDatabaseError("could_not_read_the_student"),
          try: async () =>
            await db.orm.public.Enrollment.where((x) =>
              and(
                x.studentId.eq(userId),
                x.term.some((r) => r.slug.eq(input.termSlug))
              )
            )
              .select("status")
              .first(),
        });

        if (row === null) {
          return null;
        }

        return yield* decode(
          "could_not_read_the_student",
          decodeRowResult(enrollmentStatusRowSchema, row)
        );
      }),

    findActiveStudent: (studentId) =>
      Effect.gen(function* findActiveStudentEffect() {
        const row = yield* Effect.tryPromise({
          catch: () => studentDatabaseError("could_not_read_the_student"),
          try: async () =>
            await db.orm.public.StudentProfile.where((x) =>
              and(
                x.studentId.eq(studentId),
                x.user.some((r) =>
                  and(r.archivedAt.eq(null), r.role.eq("student"))
                )
              )
            )
              .include("user", (r) =>
                r.select("email", "givenName", "id", "slug", "surname")
              )
              .first(),
        });

        if (row === null) {
          return null;
        }

        return yield* decode(
          "could_not_read_the_student",
          Result.map(
            decodeRowResult(activeStudentRowSchema, row),
            (decoded) => ({
              email: decoded.user.email,
              firstName: decoded.user.givenName,
              id: decoded.user.slug,
              surname: decoded.user.surname,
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
            await db.orm.public.User.where((x) => x.email.eq(email))
              .select("slug")
              .first(),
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

    findEnrollmentsInTermBatch: (input) =>
      Effect.gen(function* findEnrollmentsInTermBatchEffect() {
        const uniqueProfileIds = [...new Set(input.profileIds)];

        if (uniqueProfileIds.length === 0) {
          return [];
        }

        const users = yield* Effect.tryPromise({
          catch: () => studentDatabaseError("could_not_read_the_student"),
          try: async () =>
            await db.orm.public.User.where((x) =>
              and(
                x.archivedAt.eq(null),
                x.role.eq("student"),
                x.slug.in(uniqueProfileIds)
              )
            )
              .select("id", "slug")
              .all(),
        });

        const decodedUsers = yield* decode(
          "could_not_read_the_student",
          Result.all(users.map((row) => decodeRowResult(idSlugRowSchema, row)))
        );

        if (decodedUsers.length === 0) {
          return [];
        }

        const profileByUserId = new Map(
          decodedUsers.map((user) => [String(user.id), user.slug])
        );
        const userIds = decodedUsers.map((user) => user.id);

        const rows = yield* Effect.tryPromise({
          catch: () => studentDatabaseError("could_not_read_the_student"),
          try: async () =>
            await db.orm.public.Enrollment.where((x) =>
              and(
                x.studentId.in(userIds),
                x.term.some((r) => r.slug.eq(input.termSlug))
              )
            )
              .select("status", "studentId")
              .all(),
        });

        const decoded = yield* decode(
          "could_not_read_the_student",
          Result.all(
            rows.map((row) =>
              decodeRowResult(enrollmentStatusWithStudentRowSchema, row)
            )
          )
        );

        return decoded.flatMap((row) => {
          const profileId = profileByUserId.get(String(row.studentId));

          return profileId === undefined
            ? []
            : [{ profileId, status: row.status }];
        });
      }),

    findActiveStudents: (studentIds) =>
      Effect.gen(function* findActiveStudentsEffect() {
        const unique = [...new Set(studentIds)].filter(
          (studentId) => studentId.length > 0
        );

        if (unique.length === 0) {
          return [];
        }

        const rows = yield* Effect.tryPromise({
          catch: () => studentDatabaseError("could_not_read_the_student"),
          try: async () =>
            await db.orm.public.StudentProfile.where((x) =>
              and(
                x.studentId.in(unique),
                x.user.some((r) =>
                  and(r.archivedAt.eq(null), r.role.eq("student"))
                )
              )
            )
              .select("studentId")
              .include("user", (r) =>
                r.select("email", "givenName", "id", "slug", "surname")
              )
              .all(),
        });

        const decoded = yield* decode(
          "could_not_read_the_student",
          Result.all(
            rows.map((row) =>
              decodeRowResult(activeStudentWithIdRowSchema, row)
            )
          )
        );

        return decoded.map((row) => ({
          student: {
            email: row.user.email,
            firstName: row.user.givenName,
            id: row.user.slug,
            surname: row.user.surname,
            userId: String(row.user.id),
          },
          studentId: row.studentId,
        }));
      }),

    findStudentsByEmails: (emails) =>
      Effect.gen(function* findStudentsByEmailsEffect() {
        const unique = [...new Set(emails.filter((email) => email.length > 0))];

        if (unique.length === 0) {
          return [];
        }

        const rows = yield* Effect.tryPromise({
          catch: () => studentDatabaseError("could_not_read_the_student"),
          try: async () =>
            await db.orm.public.User.where((x) => x.email.in(unique))
              .select("email", "slug")
              .all(),
        });

        const decoded = yield* decode(
          "could_not_read_the_student",
          Result.all(
            rows.map((row) => decodeRowResult(studentEmailRowSchema, row))
          )
        );

        return decoded.map((row) => ({
          email: row.email,
          id: row.slug,
        }));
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
              await db.orm.public.Placement.where((x) =>
                and(
                  x.status.in([
                    "pending_requirements",
                    "pending_deployment",
                    "active",
                    "inactive",
                    "pending_completion_review",
                  ]),
                  x.studentId.eq(userId)
                )
              )
                .aggregate((a) => ({ total: a.count() }))
                .then((countRow) => countRow.total)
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
              identityCorrection: record.identityCorrection,
              metadata: { studentId: record.studentId },
            }),
        });

        return yield* decode("could_not_save_the_student", result);
      }),

    saveImportBatch: (input) =>
      withActiveDatabase((tx) =>
        Effect.gen(function* saveImportBatchEffect() {
          const outcome = yield* Effect.tryPromise({
            catch: saveStudentError("could_not_save_the_import_rows"),
            try: async () => await saveImportBatchTx(tx, input),
          });

          return yield* decode("could_not_save_the_import_rows", outcome);
        })
      ),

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
            await db.orm.public.User.where((x) =>
              and(
                x.archivedAt.eq(null),
                x.role.eq("student"),
                x.slug.in(profileIds),
                x.studentProfile.some()
              )
            )
              .select(
                "id",
                "banned",
                "status",
                "email",
                "extensionName",
                "givenName",
                "middleName",
                "slug",
                "surname"
              )
              .include("accounts", (r) => r.select("id").limit(1))
              .include("enrollments", (r) =>
                r
                  .include("program", (program) => program.select("slug"))
                  .orderBy([(x) => x.enrolledAt.desc()])
                  .limit(1)
              )
              .include("studentProfile", (r) => r.select("studentId"))
              .all(),
        });

        const queued = yield* Effect.tryPromise({
          catch: () => studentDatabaseError("could_not_read_the_students"),
          try: async () =>
            await db.orm.public.Job.where((x) =>
              and(
                x.subjectType.eq("activation"),
                x.subjectId.in(rows.map((r) => r.id))
              )
            )
              .select("subjectId")
              .all(),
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
        if (input.accounts.length === 0) {
          return { accounts: [], auditEvents: [] };
        }

        const profileIds = [
          ...new Set(input.accounts.map((account) => account.profileId)),
        ];

        const result = yield* Effect.tryPromise({
          catch: () => studentDatabaseError("could_not_create_the_accounts"),
          try: async () => {
            const users = await db.orm.public.User.where((x) =>
              and(
                x.archivedAt.eq(null),
                x.banned.eq(false),
                x.status.eq("pending_activation"),
                x.accounts.none(),
                x.role.eq("student"),
                x.slug.in(profileIds)
              )
            )
              .select("id", "slug")
              .all();

            const decodedUsers = Result.all(
              users.map((row) => decodeRowResult(idSlugRowSchema, row))
            );

            if (Result.isFailure(decodedUsers)) {
              return Result.fail(decodedUsers.failure);
            }

            const userBySlug = new Map(
              decodedUsers.success.map((user) => [user.slug, user])
            );

            const rows = input.accounts.map((account) => {
              const user = userBySlug.get(account.profileId);

              if (user === undefined) {
                throw new Error("Student not found.");
              }

              return { account, user };
            });

            await db.orm.public.Job.createAll(
              rows.map(({ account, user }) => ({
                idempotencyKey: `activation:${String(user.id)}`,
                jobType: "email_notification" as const,
                nextAttemptAt: account.releaseAt,
                subjectId: user.id,
                subjectType: "activation" as const,
              }))
            );

            return Result.succeed(rows);
          },
        });

        const rows = yield* decode("could_not_create_the_accounts", result);

        return {
          accounts: rows.map(({ account, user }) => ({
            profileId: account.profileId,
            userId: String(user.id),
          })),
          auditEvents: rows.map(
            ({ account, user }) =>
              ({
                action: "account.created",
                actorId: input.actorId,
                actorRole: input.actorRole,
                metadata: { studentId: account.studentId },
                outcome: "done",
                targetId: user.slug,
                targetType: "user",
              }) satisfies AuditInput
          ),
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
            await db.orm.public.User.where((x) =>
              and(
                x.archivedAt.eq(null),
                x.id.eq(numericId),
                x.role.eq("student"),
                x.studentProfile.some()
              )
            )
              .select("slug")
              .first(),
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

            const user = await db.orm.public.User.where((x) =>
              and(
                x.archivedAt.eq(null),
                x.id.eq(numericId),
                x.role.eq("student")
              )
            )
              .with(profileSnapshotSelect)
              .first();

            if (user === null) {
              return Result.succeed(null);
            }

            const skillRows = await db.orm.public.Skill.where((x) =>
              x.archivedAt.eq(null)
            )
              .select("name", "slug")
              .orderBy([(x) => x.name.asc()])
              .all();

            return Result.flatMap(
              decodeRowResult(
                profileSnapshotRowSchema,
                toProfileSnapshotSchemaRow(user)
              ),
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
          const setting = await db.orm.public.SystemSetting.where((x) =>
            x.settingKey.eq("files.max_size_bytes.image")
          )
            .select("settingValue")
            .first();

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
    missingDates: runOnRepository((repo) => repo.missingDates),
    verifyDate: (slug, date) =>
      runOnRepository((repo) => repo.verifyDate(slug, date)),
    listStudents: (viewer) =>
      runOnRepository((repo) => repo.listStudents(viewer)),
    listStudentsPage: (viewer, input) =>
      runOnRepository((repo) => repo.listStudentsPage(viewer, input)),
    getStudent: (id, viewer) =>
      runOnRepository((repo) => repo.getStudent(id, viewer)),
    listOptions: runOnRepository((repo) => repo.listOptions),
    findProgram: (code) => runOnRepository((repo) => repo.findProgram(code)),
    findPrograms: (codes) =>
      runOnRepository((repo) => repo.findPrograms(codes)),
    findSectionCourse: (input) =>
      runOnRepository((repo) => repo.findSectionCourse(input)),
    findTerm: (code) => runOnRepository((repo) => repo.findTerm(code)),
    findSectionForTerm: (input) =>
      runOnRepository((repo) => repo.findSectionForTerm(input)),
    findSectionsForTermBatch: (inputs) =>
      runOnRepository((repo) => repo.findSectionsForTermBatch(inputs)),
    canGraduate: (input) => runOnRepository((repo) => repo.canGraduate(input)),
    canGraduateBatch: (inputs) =>
      runOnRepository((repo) => repo.canGraduateBatch(inputs)),
    findEnrollmentInTerm: (input) =>
      runOnRepository((repo) => repo.findEnrollmentInTerm(input)),
    findEnrollmentsInTermBatch: (input) =>
      runOnRepository((repo) => repo.findEnrollmentsInTermBatch(input)),
    findActiveStudent: (studentId) =>
      runOnRepository((repo) => repo.findActiveStudent(studentId)),
    findActiveStudents: (studentIds) =>
      runOnRepository((repo) => repo.findActiveStudents(studentIds)),
    findStudentByEmail: (email) =>
      runOnRepository((repo) => repo.findStudentByEmail(email)),
    findStudentsByEmails: (emails) =>
      runOnRepository((repo) => repo.findStudentsByEmails(emails)),
    countLivePlacements: (profileId) =>
      runOnRepository((repo) => repo.countLivePlacements(profileId)),
    saveStudent: (record) =>
      runOnRepository((repo) => repo.saveStudent(record)),
    saveImportRows: (input) =>
      runOnRepository((repo) => repo.saveImportRows(input)),
    saveImportBatch: (input) =>
      runOnRepository((repo) => repo.saveImportBatch(input)),
    selectAccountCandidates: (profileIds) =>
      runOnRepository((repo) => repo.selectAccountCandidates(profileIds)),
    createAccounts: (input) =>
      runOnRepository((repo) => repo.createAccounts(input)),
    findProfileByUser: (userId) =>
      runOnRepository((repo) => repo.findProfileByUser(userId)),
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

const sectionKeyOf = (row: ImportCommitRow) =>
  `${row.termId}|${row.programId}|${row.newSection?.generatedName ?? ""}`;

const saveImportBatchTx = async (
  tx: TransactionClient,
  input: {
    actorId: string;
    actorRole: string;
    releaseAt: Date | null;
    rows: ImportCommitRow[];
  }
): Promise<Result.Result<ImportBatchOutcome, RowDecodeError>> => {
  if (input.rows.length === 0) {
    return Result.succeed({
      activationJobs: 0,
      auditEvents: [],
      sectionsCreated: [],
    });
  }

  const pendingSections = new Map<
    string,
    {
      newSection: NonNullable<ImportCommitRow["newSection"]>;
      programId: string;
      termId: string;
      yearLevel: number;
    }
  >();

  for (const row of input.rows) {
    const key = sectionKeyOf(row);

    if (row.newSection !== null && !pendingSections.has(key)) {
      pendingSections.set(key, {
        newSection: row.newSection,
        programId: row.programId,
        termId: row.termId,
        yearLevel: row.yearLevel,
      });
    }
  }

  const programSlugs = [...new Set(input.rows.map((row) => row.programId))];
  const termSlugs = [...new Set(input.rows.map((row) => row.termId))];

  const programRows = await tx.orm.public.Program.where((x) =>
    x.slug.in(programSlugs)
  )
    .select("id", "institutionId", "slug")
    .all();
  const decodedPrograms = Result.all(
    programRows.map((row) => decodeRowResult(programRefWithSlugRowSchema, row))
  );

  if (Result.isFailure(decodedPrograms)) {
    return Result.fail(decodedPrograms.failure);
  }

  const termRows = await tx.orm.public.AcademicTerm.where((x) =>
    x.slug.in(termSlugs)
  )
    .select("id", "slug")
    .all();
  const decodedTerms = Result.all(
    termRows.map((row) => decodeRowResult(idSlugRowSchema, row))
  );

  if (Result.isFailure(decodedTerms)) {
    return Result.fail(decodedTerms.failure);
  }

  const programBySlug = new Map(
    decodedPrograms.success.map((program) => [program.slug, program])
  );
  const termBySlug = new Map(
    decodedTerms.success.map((term) => [term.slug, term])
  );

  const createdSections: {
    auditEvent: AuditInput;
    key: string;
    section: NonNullable<ImportCommitRow["newSection"]>;
    slug: string;
  }[] = [];
  const sectionSlugsByKey = new Map<string, string>();
  const actorBigInt = toBigIntId(input.actorId);

  for (const [key, section] of pendingSections) {
    const program = programBySlug.get(section.programId);
    const term = termBySlug.get(section.termId);

    if (program === undefined || term === undefined) {
      throw new Error("Enrollment reference not found.");
    }

    const created = await tx.orm.public.Section.select("id", "slug").create({
      createdById: actorBigInt,
      generatedName: section.newSection.generatedName,
      programId: program.id,
      sectionIdentifier: section.newSection.letter,
      slug: randomUUID(),
      termId: term.id,
      yearLevel: section.yearLevel,
    });
    const decoded = decodeRowResult(idSlugRowSchema, created);

    if (Result.isFailure(decoded)) {
      return Result.fail(decoded.failure);
    }

    sectionSlugsByKey.set(key, decoded.success.slug);
    createdSections.push({
      auditEvent: {
        action: "section.create",
        actorId: input.actorId,
        actorRole: input.actorRole,
        metadata: {
          generatedName: section.newSection.generatedName,
        },
        outcome: "done",
        targetId: String(decoded.success.slug),
        targetType: "section",
      },
      key,
      section: section.newSection,
      slug: decoded.success.slug,
    });
  }

  const existingSlugs = [
    ...new Set(
      input.rows.flatMap((row) =>
        row.existingProfileId === null ? [] : [row.existingProfileId]
      )
    ),
  ];
  const existingBySlug = new Map<string, { id: bigint; slug: string }>();

  if (existingSlugs.length > 0) {
    const existingRows = await tx.orm.public.User.where((x) =>
      and(x.archivedAt.eq(null), x.role.eq("student"), x.slug.in(existingSlugs))
    )
      .select("id", "slug")
      .all();
    const decodedExisting = Result.all(
      existingRows.map((row) => decodeRowResult(idSlugRowSchema, row))
    );

    if (Result.isFailure(decodedExisting)) {
      return Result.fail(decodedExisting.failure);
    }

    for (const existing of decodedExisting.success) {
      if (!existingBySlug.has(existing.slug)) {
        existingBySlug.set(existing.slug, existing);
      }
    }
  }

  const rowTargets = input.rows.map((row) => {
    const sectionSlug =
      row.newSection === null
        ? row.sectionId
        : sectionSlugsByKey.get(sectionKeyOf(row));

    if (sectionSlug === undefined) {
      throw new Error("Enrollment section not found.");
    }

    const existing =
      row.existingProfileId === null
        ? null
        : existingBySlug.get(row.existingProfileId);

    if (row.existingProfileId !== null && existing === undefined) {
      throw new Error("Student not found.");
    }

    return {
      existing: existing ?? null,
      row,
      sectionSlug,
    };
  });

  const allSectionSlugs = [
    ...new Set(rowTargets.map((target) => target.sectionSlug)),
  ];
  const sectionRows = await tx.orm.public.Section.where((x) =>
    x.slug.in(allSectionSlugs)
  )
    .select("id", "slug")
    .all();
  const decodedSections = Result.all(
    sectionRows.map((row) => decodeRowResult(idSlugRowSchema, row))
  );

  if (Result.isFailure(decodedSections)) {
    return Result.fail(decodedSections.failure);
  }

  const sectionIdBySlug = new Map(
    decodedSections.success.map((section) => [section.slug, section.id])
  );

  interface PreparedImportRow {
    readonly creating: boolean;
    readonly newUserSlug: string | null;
    readonly profileSlug: string;
    readonly refs: EnrollmentRefs;
    readonly row: ImportCommitRow;
    readonly userId: bigint | null;
  }

  const preparedRows = rowTargets.map((target) => {
    const { existing, row, sectionSlug } = target;
    const program = programBySlug.get(row.programId);
    const term = termBySlug.get(row.termId);
    const sectionId = sectionIdBySlug.get(sectionSlug);

    if (
      program === undefined ||
      term === undefined ||
      sectionId === undefined
    ) {
      throw new Error("Enrollment reference not found.");
    }

    const refs: EnrollmentRefs = {
      institutionId: program.institutionId,
      programId: program.id,
      sectionId,
      termId: term.id,
    };

    if (existing !== null) {
      return {
        creating: false,
        newUserSlug: null,
        profileSlug: existing.slug,
        refs,
        row,
        userId: existing.id,
      } satisfies PreparedImportRow;
    }

    const newUserSlug = randomUUID();

    return {
      creating: true,
      newUserSlug,
      profileSlug: newUserSlug,
      refs,
      row,
      userId: null,
    } satisfies PreparedImportRow;
  });

  const creatingRows = preparedRows.filter((prepared) => prepared.creating);
  const createdUserIdBySlug = new Map<string, bigint>();

  if (creatingRows.length > 0) {
    const userInputs = creatingRows.map((prepared) => {
      const { row } = prepared;

      return {
        email: trimmedEmailOr(
          row.email.trim(),
          placeholderEmail(row.studentId)
        ),
        extensionName: row.extensionName.trim() || null,
        givenName: row.firstName.trim(),
        institutionId: prepared.refs.institutionId,
        middleName: row.middleName.trim() || null,
        mustChangePassword: true,
        name: fullName({
          extensionName: row.extensionName.trim() || null,
          givenName: row.firstName.trim(),
          middleName: row.middleName.trim() || null,
          surname: row.surname.trim(),
        }),
        role: "student" as const,
        slug: prepared.newUserSlug ?? "",
        status: "pending_activation" as const,
        surname: row.surname.trim(),
      };
    });

    const createdUsers = await tx.orm.public.User.createAll(userInputs);
    const decodedCreatedUsers = Result.all(
      createdUsers.map((row) => decodeRowResult(idSlugRowSchema, row))
    );

    if (Result.isFailure(decodedCreatedUsers)) {
      return Result.fail(decodedCreatedUsers.failure);
    }

    for (const user of decodedCreatedUsers.success) {
      createdUserIdBySlug.set(user.slug, user.id);
    }

    const usersWithIds = creatingRows.map((prepared) => {
      const userId =
        prepared.newUserSlug === null
          ? undefined
          : createdUserIdBySlug.get(prepared.newUserSlug);

      if (userId === undefined) {
        throw new Error("Enrollment reference not found.");
      }

      return { prepared, userId };
    });

    await tx.orm.public.StudentProfile.createAll(
      usersWithIds.map(({ prepared, userId }) => ({
        studentId: prepared.row.studentId,
        userId,
      }))
    );
    await tx.orm.public.Job.createAll(
      usersWithIds.map(({ userId }) => ({
        idempotencyKey: `activation:${String(userId)}`,
        jobType: "email_notification" as const,
        nextAttemptAt: input.releaseAt,
        subjectId: userId,
        subjectType: "activation",
      }))
    );
  }

  const resolvedRows: PreparedImportRow[] = preparedRows.map((prepared) => {
    if (prepared.userId !== null) {
      return prepared;
    }

    const userId =
      prepared.newUserSlug === null
        ? undefined
        : createdUserIdBySlug.get(prepared.newUserSlug);

    if (userId === undefined) {
      throw new Error("Enrollment reference not found.");
    }

    return { ...prepared, userId };
  });

  for (const prepared of resolvedRows) {
    if (prepared.userId === null) {
      throw new Error("Enrollment reference not found.");
    }

    await upsertEnrollment(
      tx,
      prepared.userId,
      prepared.refs,
      prepared.row.yearLevel,
      prepared.row.status,
      prepared.row.graduationDate,
      false
    );
  }

  const auditEvents: AuditInput[] = createdSections.map(
    (entry) => entry.auditEvent
  );

  for (const prepared of resolvedRows) {
    const { row } = prepared;

    if (prepared.creating) {
      auditEvents.push({
        action: "account.created",
        actorId: input.actorId,
        actorRole: input.actorRole,
        metadata: { studentId: row.studentId },
        outcome: "done",
        targetId: prepared.profileSlug,
        targetType: "user",
      });
    }

    auditEvents.push({
      action: prepared.creating
        ? "student.import_create"
        : "student.import_update",
      actorId: input.actorId,
      actorRole: input.actorRole,
      metadata: { line: String(row.line), studentId: row.studentId },
      outcome: "done",
      targetId: prepared.profileSlug,
      targetType: "user",
    });
  }

  return Result.succeed({
    activationJobs: creatingRows.length,
    auditEvents,
    sectionsCreated: createdSections.map(
      (entry) => entry.section.generatedName
    ),
  });
};
