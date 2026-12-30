import { randomUUID } from "node:crypto";

import type { Prisma, Semester } from "@catalyst-v2/db/generated";
import type {
  AcademicsConflictReason,
  AcademicsDatabaseReason,
} from "@core/modules/academics/application/academics-errors";
import {
  academicsConflictError,
  academicsDatabaseError,
  academicsForbiddenError,
  academicsNotFoundError,
  academicsValidationError,
  isAcademicsError,
} from "@core/modules/academics/application/academics-errors";
import type {
  AcademicsRepository,
  AcademicsRepositoryContract,
  AuditOutcome,
} from "@core/modules/academics/application/ports/academics-repository";
import { PROGRAMS } from "@core/modules/academics/catalog";
import {
  normalizeSectionCode,
  sectionCodeFor,
  sectionYearLevel,
  termsOverlap,
} from "@core/modules/academics/domain/academics";
import type { AuditInput } from "@core/modules/audit/audit.public";
import { toAuditRow } from "@core/modules/audit/audit.public";
import { isNumericId, slugify, toBigIntId } from "@core/shared/keys";
import type { RowDecodeError } from "@core/shared/persistence-row";
import {
  decodeRowEffect,
  decodeRowResult,
  liftRowResult,
} from "@core/shared/persistence-row";
import { withActiveDatabase } from "@core/shared/transaction";
import type { DatabaseClient } from "@core/shared/transaction";
import type { Schema } from "effect";
import { Effect, Result } from "effect";

import {
  adviserOptionRowSchema,
  assignmentRecordSchema,
  auditRowSchema,
  calendarTermRowSchema,
  enrollmentCountRowSchema,
  enrollmentLookupSchema,
  enrollmentSavedSchema,
  idRowSchema,
  institutionRowSchema,
  programCourseSchema,
  programLookupSchema,
  programRecordSchema,
  rosterRowSchema,
  sectionLookupSchema,
  sectionRecordSchema,
  sectionTxSchema,
  slugRowSchema,
  termLookupSchema,
  termOverlapSchema,
  termRangeRowSchema,
  termRecordSchema,
  termStateSchema,
  txAssignmentSchema,
  userLookupSchema,
} from "./academics-row-schemas";
import {
  activateTerm,
  lockTermLifecycle,
} from "./prisma-cohort-settings-repository";

type Contract = typeof AcademicsRepository.Service;

type Client = DatabaseClient;

type Tx = DatabaseClient;

type ArchiveInput = Parameters<Contract["archiveTerm"]>[0];

type CreateSectionCourseInput = Parameters<Contract["createSectionCourse"]>[0];

type AssignSectionCourseInput = Parameters<Contract["assignSectionCourse"]>[0];

type ReassignAdviserInput = Parameters<Contract["reassignAdviser"]>[0];

const audited = <T>(value: T, auditEvents: readonly AuditInput[]) =>
  ({
    auditEvents,
    value,
  }) satisfies AuditOutcome<T>;

const auditedDetail = <A, E, R>(
  outcome: AuditOutcome<string>,
  load: Effect.Effect<A, E, R>
) => load.pipe(Effect.map((value) => audited(value, outcome.auditEvents)));

const INSTITUTION_NAME = "La Concepcion College";
const COURSE_CODE = "OJT";
const COURSE_NAME = "On-the-Job Training";

const asAcademicsError = (
  cause: unknown,
  reason: AcademicsDatabaseReason,
  uniqueReason: AcademicsConflictReason = "duplicate_record"
) => {
  if (isAcademicsError(cause)) {
    return cause;
  }

  if (cause instanceof Error && isAcademicsError(cause.cause)) {
    return cause.cause;
  }

  if (cause instanceof Error && cause.message.includes("Unique constraint")) {
    return academicsConflictError(uniqueReason);
  }

  return academicsDatabaseError(reason, cause);
};

const decode = <A>(
  reason: AcademicsDatabaseReason,
  result: Result.Result<A, RowDecodeError>
) => liftRowResult(result, (cause) => asAcademicsError(cause, reason));

const dbResultCall = <A>(
  reason: AcademicsDatabaseReason,
  run: () => Promise<Result.Result<A, RowDecodeError>>,
  uniqueReason?: AcademicsConflictReason
) =>
  Effect.gen(function* dbResultCallEffect() {
    const result = yield* Effect.tryPromise({
      catch: (cause: unknown) =>
        uniqueReason === undefined
          ? asAcademicsError(cause, reason)
          : asAcademicsError(cause, reason, uniqueReason),
      try: run,
    });

    return yield* decode(reason, result);
  });

const actorBigInt = (actorId: string) => {
  const value = toBigIntId(actorId);

  if (value === null) {
    throw academicsValidationError("actor_invalid");
  }

  return value;
};

const termStateToDomain = (status: string) => {
  if (status === "upcoming") {
    return "planned";
  }

  return status;
};

const termStatusToDb = (state: string) => {
  if (state === "active") {
    return "active";
  }

  if (state === "closed") {
    return "closed";
  }

  if (state === "archived") {
    return "archived";
  }

  return "upcoming";
};

const semesterFromText = (text: string) => {
  const lower = text.toLowerCase();

  if (lower.includes("summer") || lower.includes("mid")) {
    return "summer";
  }

  if (lower.includes("second")) {
    return "second";
  }

  return "first";
};

const academicYearFromText = (text: string) => {
  const match = /\d{4}[-/]\d{2,4}/u.exec(text) ?? /\d{4}/u.exec(text);

  if (match) {
    return match[0];
  }

  const trimmed = text.trim();

  return trimmed.length > 0 ? trimmed.slice(0, 20) : "unknown";
};

const termSlugFor = (code: string, name: string) => {
  const base = code.trim().length > 0 ? code : name;

  return slugify(base, 48);
};

const parseTermParts = (code: string, name: string) => {
  const text = `${name} ${code}`;

  const parts = {
    academicYear: academicYearFromText(text),
    semester: semesterFromText(text),
  } satisfies { academicYear: string; semester: Semester };

  return parts;
};

const allowedTransitionsFor = (state: string) => {
  if (state === "active") {
    return ["closed"];
  }

  if (state === "planned") {
    return ["active", "closed"];
  }

  return [];
};

const dateKey = (value: Date) => value.toISOString().slice(0, 10);

const overlappingTermExists = async (
  client: Client,
  institutionId: bigint,
  startsAt: Date,
  endsAt: Date,
  excludeId?: bigint
) => {
  const where: Prisma.AcademicTermWhereInput = { institutionId };

  if (excludeId !== undefined) {
    where.NOT = { id: excludeId };
  }

  const terms = await client.academicTerm.findMany({
    select: { endDate: true, id: true, startDate: true },
    where,
  });

  return Result.map(
    Result.all(terms.map((term) => decodeRowResult(termOverlapSchema, term))),
    (decoded) =>
      decoded.some((term) =>
        termsOverlap(
          dateKey(startsAt),
          dateKey(endsAt),
          dateKey(term.startDate),
          dateKey(term.endDate)
        )
      )
  );
};

const ensureInstitution = async (client: Client) => {
  const bySlug = await client.institution.findFirst({
    where: { slug: "main" },
  });

  if (bySlug) {
    return decodeRowResult(institutionRowSchema, bySlug);
  }

  const existing = await client.institution.findFirst({
    orderBy: { id: "asc" },
  });

  if (existing) {
    return decodeRowResult(institutionRowSchema, existing);
  }

  const created = await client.institution.create({
    data: { name: INSTITUTION_NAME, slug: "main" },
  });

  return decodeRowResult(institutionRowSchema, created);
};

const ensurePrograms = async (client: Client, institutionId: bigint) => {
  await Promise.all(
    PROGRAMS.map(
      async (program) =>
        await client.program.upsert({
          create: {
            abbreviation: program.code.toUpperCase(),
            institutionId,
            major: null,
            name: program.name,
            ojtStartYear: program.ojtStartYear,
            requiredHoursDefault: 300,
            slug: program.code,
            status: "active",
            totalYearLevels: 4,
          },
          update: {},
          where: { slug: program.code },
        })
    )
  );
};

const findProgramByCode = async (client: Client, programCode: string) => {
  const code = programCode.trim();

  const program = await client.program.findFirst({
    where: {
      archivedAt: null,
      OR: [
        { slug: code.toLowerCase() },
        { abbreviation: { equals: code, mode: "insensitive" } },
      ],
    },
  });

  return program === null
    ? Result.succeed(null)
    : decodeRowResult(programLookupSchema, program);
};

const findTermByCode = async (client: Client, termCode: string) => {
  const code = termCode.trim();

  const bySlug = await client.academicTerm.findFirst({
    where: { archivedAt: null, slug: code },
  });

  if (bySlug) {
    return decodeRowResult(termLookupSchema, bySlug);
  }

  const byYear = await client.academicTerm.findFirst({
    where: { academicYear: code, archivedAt: null },
  });

  return byYear === null
    ? Result.succeed(null)
    : decodeRowResult(termLookupSchema, byYear);
};

const sectionSlugFor = (generatedName: string) =>
  `${slugify(generatedName.toLowerCase(), 24)}-${randomUUID().slice(0, 8)}`;

const parseSectionCode = (code: string) => {
  const normalized = normalizeSectionCode(code);
  const match = /^[A-Z]+[34](?<identifier>[A-Z]+)$/u.exec(normalized);

  return {
    identifier: match?.groups?.["identifier"] ?? "",
    normalized,
    yearLevel: sectionYearLevel(normalized),
  };
};

const findUserByIdOrSlug = async (client: Client, value: string) => {
  const trimmed = value.trim();
  const numeric = toBigIntId(trimmed);

  const pending =
    numeric === null
      ? client.user.findFirst({ where: { slug: trimmed } })
      : client.user.findUnique({ where: { id: numeric } });

  const user = await pending;

  return user === null
    ? Result.succeed(null)
    : decodeRowResult(userLookupSchema, user);
};

const requireAdviser = async (client: Client, adviserId: string) => {
  const userResult = await findUserByIdOrSlug(client, adviserId);

  if (Result.isFailure(userResult)) {
    return Result.fail(userResult.failure);
  }

  const user = userResult.success;

  if (!user) {
    throw academicsNotFoundError("adviser");
  }

  if (user.archivedAt !== null || user.status !== "active") {
    throw academicsConflictError("adviser_inactive");
  }

  if (user.role !== "adviser") {
    throw academicsConflictError("adviser_role");
  }

  return Result.succeed(user);
};

const termSelect = {
  _count: { select: { enrollments: true, sections: true } },
  academicYear: true,
  archivedAt: true,
  code: true,
  createdAt: true,
  endDate: true,
  id: true,
  institutionId: true,
  name: true,
  semester: true,
  slug: true,
  startDate: true,
  status: true,
  updatedAt: true,
} as const;

type TermRecord = Prisma.AcademicTermGetPayload<{
  select: typeof termSelect;
}>;

const toTermRow = (recordInput: TermRecord) =>
  Result.map(decodeRowResult(termRecordSchema, recordInput), (record) => ({
    archivedAt: record.archivedAt,
    code: record.code,
    courseCount: 0,
    endsAt: record.endDate,
    id: record.slug,
    name: record.name,
    sectionCount: record._count.sections,
    semester: record.semester,
    startsAt: record.startDate,
    state: termStateToDomain(record.status),
    studentCount: record._count.enrollments,
  }));

const toTermDetail = (recordInput: TermRecord) =>
  Result.map(
    Result.all({
      record: decodeRowResult(termRecordSchema, recordInput),
      row: toTermRow(recordInput),
    }),
    ({ record, row }) => ({
      ...row,
      createdAt: record.createdAt,
      updatedAt: record.updatedAt,
    })
  );

const programSelect = {
  _count: { select: { enrollments: true, sections: true } },
  abbreviation: true,
  archivedAt: true,
  id: true,
  name: true,
  ojtStartYear: true,
  requiredHoursDefault: true,
  slug: true,
  status: true,
} as const;

type ProgramRecord = Prisma.ProgramGetPayload<{
  select: typeof programSelect;
}>;

const toProgramRow = (recordInput: ProgramRecord) =>
  Result.map(decodeRowResult(programRecordSchema, recordInput), (record) => ({
    abbreviation: record.abbreviation,
    code: record.slug,
    id: record.slug,
    name: record.name,
    ojtStartYear: record.ojtStartYear,
    ojtTargetMinutes: record.requiredHoursDefault * 60,
    sectionCount: record._count.sections,
    studentCount: record._count.enrollments,
  }));

const toCourseRow = (
  programInput: { name: string; requiredHoursDefault: number; slug: string },
  livePlacementCount: number
) =>
  Result.map(decodeRowResult(programCourseSchema, programInput), (program) => ({
    code: COURSE_CODE,
    defaultHours: program.requiredHoursDefault,
    id: program.slug,
    livePlacementCount,
    name: COURSE_NAME,
    programCode: program.slug,
    programName: program.name,
  }));

const sectionSelect = {
  _count: {
    select: {
      adviserAssignments: { where: { status: "active" } },
      enrollments: { where: { status: "enrolled" } },
    },
  },
  archivedAt: true,
  generatedName: true,
  id: true,
  program: {
    select: {
      abbreviation: true,
      id: true,
      name: true,
      ojtStartYear: true,
      slug: true,
    },
  },
  sectionIdentifier: true,
  slug: true,
  term: {
    select: {
      academicYear: true,
      archivedAt: true,
      id: true,
      semester: true,
      slug: true,
      status: true,
    },
  },
  yearLevel: true,
} as const;

type SectionRecord = Prisma.SectionGetPayload<{
  select: typeof sectionSelect;
}>;

const toSectionRow = (recordInput: SectionRecord) =>
  Result.map(decodeRowResult(sectionRecordSchema, recordInput), (record) => ({
    archivedAt: record.archivedAt,
    code: record.generatedName,
    courseCount: record._count.adviserAssignments,
    id: record.slug,
    programCode: record.program.slug,
    programName: record.program.name,
    studentCount: record._count.enrollments,
    termCode: record.term.slug,
    termId: record.term.slug,
  }));

const assignmentSelect = {
  adviser: { select: { id: true, name: true } },
  adviserId: true,
  program: { select: { name: true, slug: true } },
  programId: true,
  revokedAt: true,
  section: {
    select: {
      archivedAt: true,
      generatedName: true,
      id: true,
      program: { select: { slug: true } },
      slug: true,
      term: { select: { slug: true } },
    },
  },
  sectionId: true,
  slug: true,
  status: true,
  term: { select: { slug: true } },
  termId: true,
  yearLevel: true,
} as const;

type AssignmentRecord = Prisma.AdviserAssignmentGetPayload<{
  select: typeof assignmentSelect;
}>;

interface CourseRowParts {
  adviserId: bigint;
  adviserName: string;
  archivedAt: Date | null;
  programCode: string;
  sectionCode: string;
  sectionId: string;
  slug: string;
  studentCount: number;
  termCode: string;
}

const coursePartsFor = (recordInput: AssignmentRecord, studentCount: number) =>
  Result.map(
    decodeRowResult(assignmentRecordSchema, recordInput),
    (record) => ({
      adviserId: record.adviserId,
      adviserName: record.adviser.name,
      archivedAt: record.status === "revoked" ? record.revokedAt : null,
      programCode:
        recordInput.program?.slug ?? record.section?.program.slug ?? "",
      sectionCode: record.section?.generatedName ?? "All sections",
      sectionId: record.section?.slug ?? "",
      slug: record.slug,
      studentCount,
      termCode: record.section?.term.slug ?? record.term.slug,
    })
  );

const toSectionCourseRow = (parts: CourseRowParts) => ({
  adviserId: String(parts.adviserId),
  adviserName: parts.adviserName,
  archivedAt: parts.archivedAt,
  courseCode: COURSE_CODE,
  courseName: COURSE_NAME,
  id: parts.slug,
  sectionCode: parts.sectionCode,
  sectionId: parts.sectionId,
  studentCount: parts.studentCount,
});

const toSectionCourseListRow = (parts: CourseRowParts) => ({
  ...toSectionCourseRow(parts),
  programCode: parts.programCode,
  termCode: parts.termCode,
});

const rosterForSection = async (client: Client, sectionId: bigint) => {
  const rows = await client.enrollment.findMany({
    orderBy: { enrolledAt: "asc" },
    select: {
      student: {
        select: {
          name: true,
          studentProfile: { select: { studentId: true } },
        },
      },
    },
    where: { sectionId, status: "enrolled" },
  });

  return Result.map(
    Result.all(
      rows.map((rowInput) => decodeRowResult(rosterRowSchema, rowInput))
    ),
    (decoded) =>
      decoded.map((row) => ({
        name: row.student.name,
        studentId: row.student.studentProfile?.studentId ?? "",
      }))
  );
};

const rosterForProgramTerm = async (
  client: Client,
  programId: bigint,
  termId: bigint
) => {
  const rows = await client.enrollment.findMany({
    orderBy: { enrolledAt: "asc" },
    select: {
      student: {
        select: {
          name: true,
          studentProfile: { select: { studentId: true } },
        },
      },
    },
    where: { programId, status: "enrolled", termId },
  });

  return Result.map(
    Result.all(
      rows.map((rowInput) => decodeRowResult(rosterRowSchema, rowInput))
    ),
    (decoded) =>
      decoded.map((row) => ({
        name: row.student.name,
        studentId: row.student.studentProfile?.studentId ?? "",
      }))
  );
};

const readTermDetail = async (db: DatabaseClient, slug: string) => {
  const row = await db.academicTerm.findFirst({
    select: termSelect,
    where: { slug },
  });

  return row === null ? Result.succeed(null) : toTermDetail(row);
};

const loadTermDetail = (db: DatabaseClient, slug: string) =>
  Effect.filterOrFail(
    dbResultCall("read_term", async () => await readTermDetail(db, slug)),
    (row): row is NonNullable<typeof row> => row !== null,
    () => academicsNotFoundError("term")
  );

const readSectionDetail = async (db: DatabaseClient, slug: string) => {
  const row = await db.section.findFirst({
    select: sectionSelect,
    where: { slug },
  });

  if (row === null) {
    return Result.succeed(null);
  }

  const [assignments, studentsResult] = await Promise.all([
    db.adviserAssignment.findMany({
      select: assignmentSelect,
      where: {
        OR: [
          {
            programId: row.program.id,
            termId: row.term.id,
            sectionId: null,
          },
          { sectionId: row.id },
        ],
        status: "active",
      },
    }),
    rosterForSection(db, row.id),
  ]);

  const programAssignments = assignments.filter(
    (assignment) => assignment.sectionId === null
  );

  const effectiveAssignments =
    programAssignments.length > 0 ? programAssignments : assignments;

  return studentsResult.pipe(
    Result.flatMap((students) =>
      Result.map(
        Result.all({
          courses: Result.all(
            effectiveAssignments.map((assignment) =>
              Result.map(
                coursePartsFor(assignment, students.length),
                toSectionCourseRow
              )
            )
          ),
          section: toSectionRow(row),
        }),
        ({ courses, section }) => ({ ...section, courses, students })
      )
    )
  );
};

const loadSectionDetail = (db: DatabaseClient, slug: string) =>
  Effect.filterOrFail(
    dbResultCall("read_section", async () => await readSectionDetail(db, slug)),
    (row): row is NonNullable<typeof row> => row !== null,
    () => academicsNotFoundError("section")
  );

const rosterForAssignmentRow = async (
  db: DatabaseClient,
  row: {
    programId: bigint | null;
    sectionId: bigint | null;
    termId: bigint;
  }
) => {
  if (row.sectionId !== null) {
    return await rosterForSection(db, row.sectionId);
  }

  if (row.programId !== null) {
    return await rosterForProgramTerm(db, row.programId, row.termId);
  }

  return Result.succeed([]);
};

const readSectionCourseDetail = async (db: DatabaseClient, slug: string) => {
  const row = await db.adviserAssignment.findFirst({
    select: assignmentSelect,
    where: { slug },
  });

  if (row === null) {
    return Result.succeed(null);
  }

  const studentsResult = await rosterForAssignmentRow(db, row);

  return studentsResult.pipe(
    Result.flatMap((students) =>
      Result.map(coursePartsFor(row, students.length), (parts) => ({
        ...toSectionCourseListRow(parts),
        students,
      }))
    )
  );
};

const loadSectionCourseDetail = (db: DatabaseClient, slug: string) =>
  Effect.filterOrFail(
    dbResultCall(
      "read_section_course",
      async () => await readSectionCourseDetail(db, slug)
    ),
    (row): row is NonNullable<typeof row> => row !== null,
    () => academicsNotFoundError("section_course")
  );

const archivedWhere = (archive: string | undefined) => {
  if (archive === "all") {
    return {};
  }

  if (archive === "archived") {
    return { not: null };
  }

  return { equals: null };
};

const inactiveProgramWhere = { archivedAt: null } as const;

const createTermInTransaction = async (
  tx: Tx,
  input: Parameters<Contract["createTerm"]>[0]
) => {
  const institutionResult = await ensureInstitution(tx);

  if (Result.isFailure(institutionResult)) {
    return Result.fail(institutionResult.failure);
  }

  const institution = institutionResult.success;
  const slug = termSlugFor(input.code, input.name);
  const parts = parseTermParts(input.code, input.name);

  const duplicate = await tx.academicTerm.findFirst({
    where: { slug },
  });

  if (duplicate) {
    throw academicsConflictError("term_code_exists");
  }

  const overlapResult = await overlappingTermExists(
    tx,
    institution.id,
    input.startsAt,
    input.endsAt
  );

  if (Result.isFailure(overlapResult)) {
    return Result.fail(overlapResult.failure);
  }

  if (overlapResult.success) {
    throw academicsConflictError("term_overlap");
  }

  const term = await tx.academicTerm.create({
    data: {
      academicYear: parts.academicYear,
      code: input.code,
      createdById: toBigIntId(input.actorId),
      endDate: input.endsAt,
      institutionId: institution.id,
      name: input.name,
      semester: parts.semester,
      slug,
      startDate: input.startsAt,
      status: "upcoming",
      updatedById: toBigIntId(input.actorId),
    },
  });

  const createdResult = decodeRowResult(slugRowSchema, term);

  if (Result.isFailure(createdResult)) {
    return Result.fail(createdResult.failure);
  }

  const created = createdResult.success;

  return Result.succeed(
    audited(created.slug, [
      {
        action: "term.create",
        actorId: input.actorId,
        actorRole: input.actorRole,
        outcome: "done",
        targetId: created.slug,
        targetType: "academic_term",
      },
    ])
  );
};

const findTermBySlugTx = async (tx: Tx, slug: string) => {
  const term = await tx.academicTerm.findFirst({ where: { slug } });

  if (term === null) {
    throw academicsNotFoundError("term_unknown");
  }

  return decodeRowResult(termStateSchema, term);
};

const setTermStateInTransaction = Effect.fn(
  "academics.setTermStateInTransaction"
)(function* setTermStateInTransaction(
  tx: Tx,
  input: Parameters<Contract["setTermState"]>[0]
) {
  const term = yield* dbResultCall("set_term_state", async () => {
    await lockTermLifecycle(tx);

    return await findTermBySlugTx(tx, input.id);
  });

  if (term.archivedAt !== null) {
    return yield* academicsConflictError("term_archived");
  }

  const current = termStateToDomain(term.status);

  if (!allowedTransitionsFor(current).includes(input.state)) {
    return yield* academicsConflictError("term_transition_invalid", {
      from: current,
      to: input.state,
    });
  }

  if (input.state === "active") {
    const activation = yield* Effect.tryPromise({
      catch: (cause) =>
        asAcademicsError(cause, "set_term_state", "active_term_exists_close"),
      try: async () =>
        await activateTerm(tx, {
          action: "term.state",
          activeTermPolicy: "reject",
          actorBigInt: actorBigInt(input.actorId),
          actorId: input.actorId,
          actorRole: input.actorRole,
          closed: [],
          reason: input.note,
          term,
        }),
    }).pipe(Effect.flatMap(Effect.fromResult));

    return audited(term.slug, activation.events);
  }

  const updated = yield* dbResultCall("set_term_state", async () => {
    const updatedRow = await tx.academicTerm.update({
      data: {
        status: "closed",
        updatedById: toBigIntId(input.actorId),
      },
      where: { id: term.id },
    });

    return decodeRowResult(slugRowSchema, updatedRow);
  });

  return audited(updated.slug, [
    {
      action: "term.state",
      actorId: input.actorId,
      actorRole: input.actorRole,
      outcome: "done",
      reason: input.note.length > 0 ? input.note : null,
      targetId: updated.slug,
      targetType: "academic_term",
    },
  ]);
});

const updateTermInTransaction = async (
  tx: Tx,
  input: Parameters<Contract["updateTerm"]>[0]
) => {
  await lockTermLifecycle(tx);
  const termResult = await findTermBySlugTx(tx, input.id);

  if (Result.isFailure(termResult)) {
    return Result.fail(termResult.failure);
  }

  const term = termResult.success;

  if (term.archivedAt !== null) {
    throw academicsConflictError("term_archived");
  }

  if (input.endsAt <= input.startsAt) {
    throw academicsValidationError("term_date_order");
  }

  const slug = termSlugFor(input.code, input.name);
  const parts = parseTermParts(input.code, input.name);

  const duplicate = await tx.academicTerm.findFirst({
    where: {
      NOT: { id: term.id },
      OR: [
        { slug },
        {
          academicYear: parts.academicYear,
          institutionId: term.institutionId,
          semester: parts.semester,
        },
      ],
    },
  });

  if (duplicate) {
    throw academicsConflictError("term_code_exists");
  }

  const overlapResult = await overlappingTermExists(
    tx,
    term.institutionId,
    input.startsAt,
    input.endsAt,
    term.id
  );

  if (Result.isFailure(overlapResult)) {
    return Result.fail(overlapResult.failure);
  }

  if (overlapResult.success) {
    throw academicsConflictError("term_overlap");
  }

  const updatedRow = await tx.academicTerm.update({
    data: {
      academicYear: parts.academicYear,
      code: input.code,
      endDate: input.endsAt,
      name: input.name,
      semester: parts.semester,
      slug,
      startDate: input.startsAt,
      updatedById: toBigIntId(input.actorId),
    },
    where: { id: term.id },
  });

  const updatedResult = decodeRowResult(slugRowSchema, updatedRow);

  if (Result.isFailure(updatedResult)) {
    return Result.fail(updatedResult.failure);
  }

  const updated = updatedResult.success;

  return Result.succeed(
    audited(updated.slug, [
      {
        action: "term.update",
        actorId: input.actorId,
        actorRole: input.actorRole,
        outcome: "done",
        targetId: updated.slug,
        targetType: "academic_term",
      },
    ])
  );
};

const archiveTermInTransaction = async (tx: Tx, input: ArchiveInput) => {
  await lockTermLifecycle(tx);
  const termResult = await findTermBySlugTx(tx, input.id);

  if (Result.isFailure(termResult)) {
    return Result.fail(termResult.failure);
  }

  const term = termResult.success;

  if (term.archivedAt !== null) {
    throw academicsConflictError("term_already_archived");
  }

  if (term.status === "active") {
    throw academicsConflictError("term_active_archive");
  }

  const sections = await tx.section.count({
    where: { archivedAt: null, termId: term.id },
  });

  if (sections > 0) {
    throw academicsConflictError("term_has_sections");
  }

  const updatedRow = await tx.academicTerm.update({
    data: {
      archivedAt: new Date(),
      archivedById: toBigIntId(input.actorId),
      archiveReason: input.reason.length > 0 ? input.reason : null,
      updatedById: toBigIntId(input.actorId),
    },
    where: { id: term.id },
  });

  const updatedResult = decodeRowResult(slugRowSchema, updatedRow);

  if (Result.isFailure(updatedResult)) {
    return Result.fail(updatedResult.failure);
  }

  const updated = updatedResult.success;

  return Result.succeed(
    audited(updated.slug, [
      {
        action: "term.archived",
        actorId: input.actorId,
        actorRole: input.actorRole,
        outcome: "done",
        reason: input.reason.length > 0 ? input.reason : null,
        targetId: updated.slug,
        targetType: "academic_term",
      },
    ])
  );
};

const restoreTermInTransaction = async (tx: Tx, input: ArchiveInput) => {
  await lockTermLifecycle(tx);
  const termResult = await findTermBySlugTx(tx, input.id);

  if (Result.isFailure(termResult)) {
    return Result.fail(termResult.failure);
  }

  const term = termResult.success;

  if (term.archivedAt === null) {
    throw academicsConflictError("term_not_archived");
  }

  const updatedRow = await tx.academicTerm.update({
    data: {
      archivedAt: null,
      archivedById: null,
      archiveReason: null,
      updatedById: toBigIntId(input.actorId),
    },
    where: { id: term.id },
  });

  const updatedResult = decodeRowResult(slugRowSchema, updatedRow);

  if (Result.isFailure(updatedResult)) {
    return Result.fail(updatedResult.failure);
  }

  const updated = updatedResult.success;

  return Result.succeed(
    audited(updated.slug, [
      {
        action: "term.restored",
        actorId: input.actorId,
        actorRole: input.actorRole,
        outcome: "done",
        reason: input.reason.length > 0 ? input.reason : null,
        targetId: updated.slug,
        targetType: "academic_term",
      },
    ])
  );
};

const createSectionInTransaction = async (
  tx: Tx,
  input: Parameters<Contract["createSection"]>[0]
) => {
  const institutionResult = await ensureInstitution(tx);

  if (Result.isFailure(institutionResult)) {
    return Result.fail(institutionResult.failure);
  }

  const institution = institutionResult.success;
  await ensurePrograms(tx, institution.id);

  const programResult = await findProgramByCode(tx, input.programCode);

  if (Result.isFailure(programResult)) {
    return Result.fail(programResult.failure);
  }

  const program = programResult.success;

  if (program === null) {
    throw academicsNotFoundError("program_unknown");
  }

  const termResult = await findTermByCode(tx, input.termCode);

  if (Result.isFailure(termResult)) {
    return Result.fail(termResult.failure);
  }

  const term = termResult.success;

  if (term === null) {
    throw academicsNotFoundError("term_unknown");
  }

  const yearLevel = program.ojtStartYear;

  const identifier = input.sectionLetter.trim().toUpperCase();

  const code = sectionCodeFor(
    program.abbreviation,
    program.ojtStartYear,
    input.sectionLetter
  );

  const duplicate = await tx.section.findFirst({
    where: {
      programId: program.id,
      sectionIdentifier: identifier,
      termId: term.id,
      yearLevel,
    },
  });

  if (duplicate) {
    throw academicsValidationError("section_duplicate", { code });
  }

  const sectionRow = await tx.section.create({
    data: {
      createdById: toBigIntId(input.actorId),
      generatedName: code,
      programId: program.id,
      sectionIdentifier: identifier,
      slug: sectionSlugFor(code),
      termId: term.id,
      updatedById: toBigIntId(input.actorId),
      yearLevel,
    },
  });

  const sectionResult = decodeRowResult(slugRowSchema, sectionRow);

  if (Result.isFailure(sectionResult)) {
    return Result.fail(sectionResult.failure);
  }

  const section = sectionResult.success;

  return Result.succeed(
    audited(section.slug, [
      {
        action: "section.create",
        actorId: input.actorId,
        actorRole: "admin",
        outcome: "done",
        targetId: section.slug,
        targetType: "section",
      },
    ])
  );
};

const findSectionBySlugTx = async (tx: Tx, slug: string) => {
  const section = await tx.section.findFirst({
    include: { program: true, term: true },
    where: { slug },
  });

  if (section === null) {
    throw academicsNotFoundError("section_unknown");
  }

  return decodeRowResult(sectionTxSchema, section);
};

const updateSectionInTransaction = async (
  tx: Tx,
  input: Parameters<Contract["updateSection"]>[0]
) => {
  const sectionResult = await findSectionBySlugTx(tx, input.id);

  if (Result.isFailure(sectionResult)) {
    return Result.fail(sectionResult.failure);
  }

  const section = sectionResult.success;

  if (section.archivedAt !== null) {
    throw academicsConflictError("section_archived");
  }

  const parsed = parseSectionCode(input.code);

  if (parsed.yearLevel === null || parsed.identifier.length === 0) {
    throw academicsValidationError("section_code_no_year");
  }

  if (parsed.yearLevel !== section.program.ojtStartYear) {
    throw academicsValidationError("section_year_mismatch");
  }

  const duplicate = await tx.section.findFirst({
    where: {
      NOT: { id: section.id },
      programId: section.programId,
      sectionIdentifier: parsed.identifier,
      termId: section.termId,
      yearLevel: parsed.yearLevel,
    },
  });

  if (duplicate) {
    throw academicsConflictError("section_code_exists");
  }

  await tx.section.update({
    data: {
      generatedName: parsed.normalized,
      sectionIdentifier: parsed.identifier,
      updatedById: toBigIntId(input.actorId),
      yearLevel: parsed.yearLevel,
    },
    where: { id: section.id },
  });

  return Result.succeed(
    audited(section.slug, [
      {
        action: "section.update",
        actorId: input.actorId,
        actorRole: input.actorRole,
        outcome: "done",
        targetId: section.slug,
        targetType: "section",
      },
    ])
  );
};

const archiveSectionInTransaction = async (tx: Tx, input: ArchiveInput) => {
  const sectionResult = await findSectionBySlugTx(tx, input.id);

  if (Result.isFailure(sectionResult)) {
    return Result.fail(sectionResult.failure);
  }

  const section = sectionResult.success;

  if (section.archivedAt !== null) {
    throw academicsConflictError("section_already_archived");
  }

  const assignments = await tx.adviserAssignment.count({
    where: { sectionId: section.id, status: "active" },
  });

  if (assignments > 0) {
    throw academicsConflictError("section_has_courses");
  }

  await tx.section.update({
    data: {
      archivedAt: new Date(),
      archivedById: toBigIntId(input.actorId),
      archiveReason: input.reason.length > 0 ? input.reason : null,
      status: "archived",
      updatedById: toBigIntId(input.actorId),
    },
    where: { id: section.id },
  });

  return Result.succeed(
    audited(section.slug, [
      {
        action: "section.archived",
        actorId: input.actorId,
        actorRole: input.actorRole,
        outcome: "done",
        reason: input.reason.length > 0 ? input.reason : null,
        targetId: section.slug,
        targetType: "section",
      },
    ])
  );
};

const restoreSectionInTransaction = async (tx: Tx, input: ArchiveInput) => {
  const sectionResult = await findSectionBySlugTx(tx, input.id);

  if (Result.isFailure(sectionResult)) {
    return Result.fail(sectionResult.failure);
  }

  const section = sectionResult.success;

  if (section.archivedAt === null) {
    throw academicsConflictError("section_not_archived");
  }

  if (section.term.archivedAt !== null) {
    throw academicsConflictError("term_restore_first");
  }

  await tx.section.update({
    data: {
      archivedAt: null,
      archivedById: null,
      archiveReason: null,
      status: "active",
      updatedById: toBigIntId(input.actorId),
    },
    where: { id: section.id },
  });

  return Result.succeed(
    audited(section.slug, [
      {
        action: "section.restored",
        actorId: input.actorId,
        actorRole: input.actorRole,
        outcome: "done",
        reason: input.reason.length > 0 ? input.reason : null,
        targetId: section.slug,
        targetType: "section",
      },
    ])
  );
};

const findAssignmentBySlugTx = async (tx: Tx, slug: string) => {
  const row = await tx.adviserAssignment.findFirst({
    include: {
      adviser: { select: { name: true } },
      section: {
        include: {
          program: { select: { id: true, slug: true } },
          term: { select: { archivedAt: true, slug: true, status: true } },
        },
      },
    },
    where: { slug },
  });

  if (row === null) {
    throw academicsNotFoundError("section_course_unknown");
  }

  return decodeRowResult(txAssignmentSchema, row);
};

const assignProgramAdviserTx = async (
  tx: Tx,
  input: {
    actorId: string;
    adviserId: string;
    programId: bigint;
    termId: bigint;
    yearLevel: number;
  }
) => {
  const adviserResult = await requireAdviser(tx, input.adviserId);

  if (Result.isFailure(adviserResult)) {
    return Result.fail(adviserResult.failure);
  }

  const adviser = adviserResult.success;

  const existing = await tx.adviserAssignment.findFirst({
    where: {
      programId: input.programId,
      sectionId: null,
      status: "active",
      termId: input.termId,
    },
  });

  if (existing !== null) {
    if (existing.adviserId === adviser.id) {
      return Result.succeed({ created: false, slug: existing.slug });
    }

    throw academicsConflictError("program_adviser_exists");
  }

  const createdRow = await tx.adviserAssignment.create({
    data: {
      adviserId: adviser.id,
      assignedById: actorBigInt(input.actorId),
      programId: input.programId,
      sectionId: null,
      slug: randomUUID(),
      status: "active",
      termId: input.termId,
      yearLevel: input.yearLevel,
    },
  });

  const createdResult = decodeRowResult(slugRowSchema, createdRow);

  if (Result.isFailure(createdResult)) {
    return Result.fail(createdResult.failure);
  }

  return Result.succeed({ created: true, slug: createdResult.success.slug });
};

const assignProgramAdviserInTransaction = async (
  tx: Tx,
  input: Parameters<Contract["assignProgramAdviser"]>[0]
) => {
  const programResult = await findProgramByCode(tx, input.programCode);

  if (Result.isFailure(programResult)) {
    return Result.fail(programResult.failure);
  }

  const program = programResult.success;

  if (program === null) {
    throw academicsNotFoundError("program_unknown");
  }

  const termResult = await findTermByCode(tx, input.termCode);

  if (Result.isFailure(termResult)) {
    return Result.fail(termResult.failure);
  }

  const term = termResult.success;

  if (term === null) {
    throw academicsNotFoundError("term_unknown");
  }

  const assigned = await assignProgramAdviserTx(tx, {
    actorId: input.actorId,
    adviserId: input.adviserId,
    programId: program.id,
    termId: term.id,
    yearLevel: program.ojtStartYear,
  });

  if (Result.isFailure(assigned)) {
    return Result.fail(assigned.failure);
  }

  return Result.succeed(
    audited(assigned.success.slug, [
      {
        action: "program_adviser.assigned",
        actorId: input.actorId,
        actorRole: "admin",
        metadata: {
          programCode: program.slug,
          termCode: term.slug,
        },
        outcome: "done",
        targetId: assigned.success.slug,
        targetType: "adviser_assignment",
      },
    ])
  );
};

const createSectionCourseInTransaction = async (
  tx: Tx,
  input: CreateSectionCourseInput
) => {
  const sectionRow = await tx.section.findFirst({
    where: { slug: input.sectionId },
  });

  if (sectionRow === null) {
    throw academicsNotFoundError("section_unknown");
  }

  const sectionResult = decodeRowResult(sectionLookupSchema, sectionRow);

  if (Result.isFailure(sectionResult)) {
    return Result.fail(sectionResult.failure);
  }

  const section = sectionResult.success;

  if (section.archivedAt !== null) {
    throw academicsConflictError("section_archived");
  }

  if (input.courseCode.trim().toUpperCase() !== COURSE_CODE) {
    throw academicsNotFoundError("course");
  }

  const assigned = await assignProgramAdviserTx(tx, {
    actorId: input.actorId,
    adviserId: input.adviserId,
    programId: section.programId,
    termId: section.termId,
    yearLevel: section.yearLevel,
  });

  if (Result.isFailure(assigned)) {
    return Result.fail(assigned.failure);
  }

  return Result.succeed(
    audited(
      assigned.success.slug,
      assigned.success.created
        ? [
            {
              action: "section_course.created",
              actorId: input.actorId,
              actorRole: "admin",
              metadata: {
                courseCode: COURSE_CODE,
                programId: section.programId.toString(),
                termId: section.termId.toString(),
              },
              outcome: "done",
              targetId: assigned.success.slug,
              targetType: "adviser_assignment",
            },
          ]
        : []
    )
  );
};

type TxAssignment = Schema.Schema.Type<typeof txAssignmentSchema>;

interface HandoffContext {
  readonly adviserId: bigint;
  readonly formerName: string;
  readonly nextName: string;
  readonly programCode: string | null;
  readonly programLabel: string;
  readonly termCode: string | null;
  readonly termLabel: string;
}

const loadHandoffContext = async (
  tx: Tx,
  existing: TxAssignment,
  nextAdviserId: bigint
) => {
  const [programRow, termRow, formerRow, nextRow] = await Promise.all([
    existing.programId === null
      ? Promise.resolve(null)
      : tx.program.findUnique({ where: { id: existing.programId } }),
    tx.academicTerm.findUnique({ where: { id: existing.termId } }),
    tx.user.findUnique({ where: { id: existing.adviserId } }),
    tx.user.findUnique({ where: { id: nextAdviserId } }),
  ]);

  return {
    adviserId: nextAdviserId,
    formerName: formerRow?.name ?? "Former adviser",
    nextName: nextRow?.name ?? "New adviser",
    programCode: programRow?.slug ?? null,
    programLabel: programRow?.name ?? programRow?.slug ?? "Program",
    termCode: termRow?.slug ?? null,
    termLabel: termRow?.name ?? termRow?.slug ?? "Term",
  };
};

const transferDependentPlacements = async (
  tx: Tx,
  existing: TxAssignment,
  nextAdviserId: bigint
) => {
  const where: Prisma.PlacementWhereInput = {
    adviserId: existing.adviserId,
    OR: [
      { enrollment: { termId: existing.termId } },
      { section: { termId: existing.termId } },
    ],
    status: {
      in: [
        "pending_requirements",
        "pending_deployment",
        "active",
        "inactive",
        "pending_completion_review",
      ],
    },
  };

  if (existing.sectionId !== null) {
    where.sectionId = existing.sectionId;
  }

  if (existing.programId !== null) {
    where.programId = existing.programId;
  }

  return await tx.placement.updateManyAndReturn({
    data: { adviserId: nextAdviserId },
    select: { slug: true, studentId: true },
    where,
  });
};

const handoffNotices = (input: {
  context: HandoffContext;
  createdSlug: string;
  formerAdviserId: bigint;
  nextAdviserId: bigint;
  placements: readonly { studentId: bigint }[];
  reason: string;
}) => {
  const recipientIds = new Set<bigint>([
    input.formerAdviserId,
    input.nextAdviserId,
    ...input.placements.map((placement) => placement.studentId),
  ]);

  const { context, createdSlug, reason } = input;

  return [...recipientIds].map((recipientId) => {
    let title = "Your OJT adviser changed";
    let body = `Your OJT adviser for ${context.programLabel} changed from ${context.formerName} to ${context.nextName}. Reason: ${reason}`;

    if (recipientId === input.formerAdviserId) {
      title = "Program adviser handoff";
      body = `You no longer own ${context.programLabel} for ${context.termLabel}. ${context.nextName} took over. Reason: ${reason}`;
    } else if (recipientId === input.nextAdviserId) {
      title = "Program adviser assignment";
      body = `You now own ${context.programLabel} for ${context.termLabel}. ${input.placements.length} placement(s) transferred from ${context.formerName}. Reason: ${reason}`;
    }

    return {
      body,
      notificationType: "announcement" as const,
      recipientId,
      slug: randomUUID(),
      subjectId: null,
      subjectSlug: createdSlug,
      subjectType: "adviser_assignment",
      title,
    };
  });
};

const handoffAuditEvents = (input: {
  actorId: string;
  context: HandoffContext;
  createdSlug: string;
  existing: TxAssignment;
  placements: readonly { slug: string }[];
  reason: string;
}) => [
  {
    action: "program_adviser.handoff",
    actorId: input.actorId,
    actorRole: "admin",
    metadata: {
      fromAdviserId: String(input.existing.adviserId),
      previousAssignmentId: input.existing.slug,
      programCode: input.context.programCode,
      termCode: input.context.termCode,
      toAdviserId: String(input.context.adviserId),
      transferredPlacements: input.placements.length,
    },
    outcome: "done" as const,
    reason: input.reason,
    targetId: input.createdSlug,
    targetType: "adviser_assignment",
  },
  ...input.placements.map((placement) => ({
    action: "placement.adviser_transferred",
    actorId: input.actorId,
    actorRole: "admin",
    metadata: {
      fromAdviserId: String(input.existing.adviserId),
      toAdviserId: String(input.context.adviserId),
    },
    outcome: "done" as const,
    reason: input.reason,
    targetId: placement.slug,
    targetType: "placement",
  })),
];

const reassignAdviserInTransaction = async (
  tx: Tx,
  input: ReassignAdviserInput
) => {
  const existingResult = await findAssignmentBySlugTx(tx, input.id);

  if (Result.isFailure(existingResult)) {
    return Result.fail(existingResult.failure);
  }

  const existing = existingResult.success;

  if (existing.status !== "active") {
    throw academicsConflictError("section_course_archived");
  }

  const reason = input.reason.trim();

  if (reason.length === 0) {
    throw academicsValidationError("handoff_reason_required");
  }

  const adviserResult = await requireAdviser(tx, input.adviserId);

  if (Result.isFailure(adviserResult)) {
    return Result.fail(adviserResult.failure);
  }

  const adviser = adviserResult.success;

  if (adviser.id === existing.adviserId) {
    return Result.succeed(audited(existing.slug, []));
  }

  const context = await loadHandoffContext(tx, existing, adviser.id);

  const placements = await transferDependentPlacements(
    tx,
    existing,
    adviser.id
  );

  await tx.adviserAssignment.update({
    data: {
      revokeReason: reason,
      revokedAt: new Date(),
      status: "superseded",
    },
    where: { id: existing.id },
  });

  const createdRow = await tx.adviserAssignment.create({
    data: {
      adviserId: adviser.id,
      assignedById: actorBigInt(input.actorId),
      programId: existing.programId,
      sectionId: existing.sectionId,
      slug: randomUUID(),
      status: "active",
      termId: existing.termId,
      yearLevel: existing.yearLevel,
    },
  });

  const createdResult = decodeRowResult(slugRowSchema, createdRow);

  if (Result.isFailure(createdResult)) {
    return Result.fail(createdResult.failure);
  }

  const created = createdResult.success;

  const notices = handoffNotices({
    context,
    createdSlug: created.slug,
    formerAdviserId: existing.adviserId,
    nextAdviserId: adviser.id,
    placements,
    reason,
  });

  if (notices.length > 0) {
    await tx.notification.createMany({ data: notices });
  }

  return Result.succeed(
    audited(
      created.slug,
      handoffAuditEvents({
        actorId: input.actorId,
        context,
        createdSlug: created.slug,
        existing,
        placements,
        reason,
      })
    )
  );
};

const archiveSectionCourseInTransaction = async (
  tx: Tx,
  input: ArchiveInput
) => {
  const existingResult = await findAssignmentBySlugTx(tx, input.id);

  if (Result.isFailure(existingResult)) {
    return Result.fail(existingResult.failure);
  }

  const existing = existingResult.success;

  if (existing.status === "revoked") {
    throw academicsConflictError("section_course_already_archived");
  }

  const enrollmentWhere: Prisma.EnrollmentWhereInput = {
    status: "enrolled",
  };

  const placementWhere: Prisma.PlacementWhereInput = { status: "active" };

  if (existing.sectionId !== null) {
    enrollmentWhere.sectionId = existing.sectionId;
    placementWhere.sectionId = existing.sectionId;
  } else if (existing.programId === null) {
    enrollmentWhere.sectionId = -1;
    placementWhere.sectionId = -1;
  } else {
    enrollmentWhere.programId = existing.programId;
    enrollmentWhere.termId = existing.termId;
    placementWhere.programId = existing.programId;
  }

  if (existing.sectionId !== null) {
    const [enrollments, placements] = await Promise.all([
      tx.enrollment.count({ where: enrollmentWhere }),
      tx.placement.count({ where: placementWhere }),
    ]);

    if (enrollments > 0 || placements > 0) {
      throw academicsConflictError("section_course_in_use");
    }
  }

  await tx.adviserAssignment.update({
    data: {
      revokeReason: input.reason.length > 0 ? input.reason : null,
      revokedAt: new Date(),
      status: "revoked",
    },
    where: { id: existing.id },
  });

  return Result.succeed(
    audited(existing.slug, [
      {
        action: "section_course.archived",
        actorId: input.actorId,
        actorRole: input.actorRole,
        outcome: "done",
        reason: input.reason.length > 0 ? input.reason : null,
        targetId: existing.slug,
        targetType: "adviser_assignment",
      },
    ])
  );
};

const restoreSectionCourseInTransaction = async (
  tx: Tx,
  input: ArchiveInput
) => {
  const existingResult = await findAssignmentBySlugTx(tx, input.id);

  if (Result.isFailure(existingResult)) {
    return Result.fail(existingResult.failure);
  }

  const existing = existingResult.success;

  if (existing.status !== "revoked") {
    throw academicsConflictError("section_course_not_archived");
  }

  if (existing.section?.archivedAt !== null && existing.section !== null) {
    throw academicsConflictError("section_restore_first");
  }

  if (existing.sectionId === null && existing.programId !== null) {
    const active = await tx.adviserAssignment.findFirst({
      where: {
        programId: existing.programId,
        sectionId: null,
        status: "active",
        termId: existing.termId,
      },
    });

    if (active !== null) {
      throw academicsConflictError("program_adviser_exists");
    }
  }

  await tx.adviserAssignment.update({
    data: { revokeReason: null, revokedAt: null, status: "active" },
    where: { id: existing.id },
  });

  return Result.succeed(
    audited(existing.slug, [
      {
        action: "section_course.restored",
        actorId: input.actorId,
        actorRole: input.actorRole,
        outcome: "done",
        reason: input.reason.length > 0 ? input.reason : null,
        targetId: existing.slug,
        targetType: "adviser_assignment",
      },
    ])
  );
};

type TxSection = NonNullable<TxAssignment["section"]>;

const programAssignmentSectionSelect = {
  archivedAt: true,
  generatedName: true,
  id: true,
  program: { select: { id: true, slug: true } },
  programId: true,
  sectionIdentifier: true,
  slug: true,
  term: { select: { archivedAt: true, slug: true, status: true } },
  termId: true,
  yearLevel: true,
} as const;

const assertSelectableSection = (section: {
  archivedAt: Date | null;
  term: { archivedAt: Date | null; status: string };
}) => {
  if (section.archivedAt !== null) {
    throw academicsConflictError("section_archived_plain");
  }

  if (section.term.archivedAt !== null) {
    throw academicsConflictError("term_archived_plain");
  }

  if (section.term.status !== "active") {
    throw academicsConflictError("section_course_inactive_term");
  }
};

const findProgramAssignmentSection = async (
  tx: Tx,
  assignment: TxAssignment,
  input: { sectionId?: string | undefined; studentId: bigint }
) => {
  if (input.sectionId !== undefined) {
    return await tx.section.findFirst({
      select: programAssignmentSectionSelect,
      where: { slug: input.sectionId },
    });
  }

  if (assignment.programId === null) {
    return null;
  }

  const enrollment = await tx.enrollment.findFirst({
    select: { section: { select: programAssignmentSectionSelect } },
    where: {
      programId: assignment.programId,
      status: "enrolled",
      studentId: input.studentId,
      termId: assignment.termId,
    },
  });

  return enrollment?.section ?? null;
};

const assignableSectionFor = async (
  tx: Tx,
  assignment: TxAssignment,
  input: { sectionId?: string | undefined; studentId: bigint }
) => {
  if (assignment.status !== "active") {
    throw academicsConflictError("section_course_archived_plain");
  }

  if (assignment.section !== null && assignment.sectionId !== null) {
    assertSelectableSection(assignment.section);

    return assignment.section;
  }

  const sectionRow = await findProgramAssignmentSection(tx, assignment, input);

  if (sectionRow === null) {
    throw academicsNotFoundError("section_unknown");
  }

  if (
    sectionRow.programId !== assignment.programId ||
    sectionRow.termId !== assignment.termId
  ) {
    throw academicsConflictError("adviser_scope_mismatch");
  }

  if (sectionRow.archivedAt !== null) {
    throw academicsConflictError("section_archived_plain");
  }

  if (sectionRow.term.archivedAt !== null) {
    throw academicsConflictError("term_archived_plain");
  }

  if (sectionRow.term.status !== "active") {
    throw academicsConflictError("section_course_inactive_term");
  }

  return {
    archivedAt: sectionRow.archivedAt,
    generatedName: sectionRow.generatedName,
    id: sectionRow.id,
    program: sectionRow.program,
    programId: sectionRow.programId,
    sectionIdentifier: sectionRow.sectionIdentifier,
    slug: sectionRow.slug,
    term: sectionRow.term,
    termId: sectionRow.termId,
    yearLevel: sectionRow.yearLevel,
  };
};

const requireStudent = async (tx: Tx, profileId: string) => {
  const studentResult = await findUserByIdOrSlug(tx, profileId);

  if (Result.isFailure(studentResult)) {
    return Result.fail(studentResult.failure);
  }

  const student = studentResult.success;

  if (student === null) {
    throw academicsNotFoundError("student");
  }

  return Result.succeed(student);
};

type StudentRecord = Schema.Schema.Type<typeof userLookupSchema>;

type EnrollmentRecord = Awaited<ReturnType<Tx["enrollment"]["findUnique"]>>;

const checkExistingEnrollment = (
  existingInput: EnrollmentRecord,
  section: TxSection
) => {
  if (existingInput === null) {
    return Result.succeed(undefined);
  }

  const existingResult = decodeRowResult(enrollmentLookupSchema, existingInput);

  if (Result.isFailure(existingResult)) {
    return Result.fail(existingResult.failure);
  }

  const existing = existingResult.success;

  if (existing.programId !== section.programId) {
    throw academicsConflictError("enrollment_program_mismatch");
  }

  if (existing.yearLevel !== section.yearLevel) {
    throw academicsConflictError("enrollment_year_mismatch");
  }

  return Result.succeed(undefined);
};

const enrollmentResultFor = (
  enrollmentSlug: string,
  status: string,
  student: StudentRecord,
  assignment: TxAssignment
) => ({
  id: enrollmentSlug,
  profileId: String(student.id),
  sectionCourseId: assignment.slug,
  status,
});

const assertNoActivePlacement = async (tx: Tx, studentId: bigint) => {
  const placements = await tx.placement.count({
    where: { status: "active", studentId },
  });

  if (placements > 0) {
    throw academicsConflictError("active_placement_exists");
  }
};

const assignSectionCourseInTransaction = async (
  tx: Tx,
  input: AssignSectionCourseInput
) => {
  const assignmentResult = await findAssignmentBySlugTx(
    tx,
    input.sectionCourseId
  );

  if (Result.isFailure(assignmentResult)) {
    return Result.fail(assignmentResult.failure);
  }

  const assignment = assignmentResult.success;

  const studentResult = await requireStudent(tx, input.profileId);

  if (Result.isFailure(studentResult)) {
    return Result.fail(studentResult.failure);
  }

  const student = studentResult.success;

  const section = await assignableSectionFor(tx, assignment, {
    sectionId: input.sectionId,
    studentId: student.id,
  });

  const existingRow = await tx.enrollment.findUnique({
    where: {
      studentId_termId: {
        studentId: student.id,
        termId: assignment.termId,
      },
    },
  });

  const checkResult = checkExistingEnrollment(existingRow, section);

  if (Result.isFailure(checkResult)) {
    return Result.fail(checkResult.failure);
  }

  const existingResult =
    existingRow === null
      ? Result.succeed(null)
      : decodeRowResult(enrollmentLookupSchema, existingRow);

  if (Result.isFailure(existingResult)) {
    return Result.fail(existingResult.failure);
  }

  const existing = existingResult.success;

  if (existing?.sectionId === section.id && existing.status === "enrolled") {
    return Result.succeed(
      audited(
        enrollmentResultFor(
          existing.slug,
          existing.status,
          student,
          assignment
        ),
        []
      )
    );
  }

  await assertNoActivePlacement(tx, student.id);

  const enrollmentRow = await tx.enrollment.upsert({
    create: {
      programId: section.programId,
      sectionId: section.id,
      slug: randomUUID(),
      status: "enrolled",
      studentId: student.id,
      termId: assignment.termId,
      yearLevel: section.yearLevel,
    },
    update: {
      endedAt: null,
      programId: section.programId,
      sectionId: section.id,
      status: "enrolled",
      yearLevel: section.yearLevel,
    },
    where: {
      studentId_termId: {
        studentId: student.id,
        termId: assignment.termId,
      },
    },
  });

  const enrollmentResult = decodeRowResult(
    enrollmentSavedSchema,
    enrollmentRow
  );

  if (Result.isFailure(enrollmentResult)) {
    return Result.fail(enrollmentResult.failure);
  }

  const enrollment = enrollmentResult.success;

  return Result.succeed(
    audited(
      enrollmentResultFor(
        enrollment.slug,
        enrollment.status,
        student,
        assignment
      ),
      [
        {
          action: "course_enrollment.assigned",
          actorId: input.actorId,
          actorRole: "admin",
          metadata: { sectionCourseId: assignment.slug },
          outcome: "done",
          targetId: enrollment.slug,
          targetType: "enrollment",
        },
      ]
    )
  );
};

const runWithClient = async <A>(
  client: DatabaseClient,
  run: (tx: DatabaseClient) => Promise<A>
) => await run(client);

const readProgramRow = async (db: DatabaseClient, slug: string) => {
  const program = await db.program.findFirst({
    select: programSelect,
    where: { slug },
  });

  if (program === null) {
    throw academicsNotFoundError("program");
  }

  return toProgramRow(program);
};

const livePlacementCountFor = async (db: DatabaseClient, programId: bigint) =>
  await db.placement.count({
    where: { programId, status: "active" },
  });

const sectionCourseListWhere = (
  search: string,
  matchingAdviserIds: bigint[]
) => {
  const where: Prisma.AdviserAssignmentWhereInput = {
    OR: [{ sectionId: null }, { sectionId: { not: null } }],
    status: "active",
  };

  if (search.length === 0) {
    return where;
  }

  const programSearch = {
    OR: [
      { slug: { contains: search, mode: "insensitive" as const } },
      { abbreviation: { contains: search, mode: "insensitive" as const } },
      { name: { contains: search, mode: "insensitive" as const } },
    ],
  };

  const termSearch = {
    OR: [
      { slug: { contains: search, mode: "insensitive" as const } },
      { academicYear: { contains: search, mode: "insensitive" as const } },
    ],
  };

  where.AND = [
    {
      OR: [
        { program: programSearch },
        { section: { program: programSearch } },
        { term: termSearch },
        {
          section: { generatedName: { contains: search, mode: "insensitive" } },
        },
        { section: { term: termSearch } },
        ...(matchingAdviserIds.length > 0
          ? [{ adviserId: { in: matchingAdviserIds } }]
          : []),
      ],
    },
  ];

  return where;
};

const enrollmentCountsFor = async (
  db: DatabaseClient,
  sectionIds: bigint[]
) => {
  if (sectionIds.length === 0) {
    return Result.succeed(new Map<bigint | null, number>());
  }

  const grouped = await db.enrollment.groupBy({
    by: ["sectionId"],
    _count: { _all: true },
    where: { sectionId: { in: sectionIds }, status: "enrolled" },
  });

  return Result.map(
    Result.all(
      grouped.map((row) => decodeRowResult(enrollmentCountRowSchema, row))
    ),
    (decoded) => new Map(decoded.map((row) => [row.sectionId, row._count._all]))
  );
};

const readSectionCourseList = async (db: DatabaseClient, rawSearch: string) => {
  const search = rawSearch.trim();

  const matchingRows =
    search.length === 0
      ? []
      : await db.user.findMany({
          select: { id: true },
          where: { name: { contains: search, mode: "insensitive" } },
        });

  const matchingIdsResult = Result.map(
    Result.all(matchingRows.map((row) => decodeRowResult(idRowSchema, row))),
    (decoded) => decoded.map((row) => row.id)
  );

  if (Result.isFailure(matchingIdsResult)) {
    return Result.fail(matchingIdsResult.failure);
  }

  const where = sectionCourseListWhere(search, matchingIdsResult.success);

  const rows = await db.adviserAssignment.findMany({
    orderBy: [{ termId: "desc" }, { programId: "asc" }],
    select: assignmentSelect,
    where,
  });

  const sectionIds = rows.flatMap((row) =>
    row.sectionId === null ? [] : [row.sectionId]
  );

  const [countsResult, programCounts] = await Promise.all([
    enrollmentCountsFor(db, sectionIds),
    Promise.all(
      rows.map(async (row) =>
        row.sectionId === null && row.programId !== null
          ? await db.enrollment.count({
              where: {
                programId: row.programId,
                status: "enrolled",
                termId: row.termId,
              },
            })
          : 0
      )
    ),
  ]);

  return countsResult.pipe(
    Result.flatMap((counts) =>
      Result.all(
        rows.map((row, index) =>
          Result.map(
            coursePartsFor(
              row,
              row.sectionId === null
                ? (programCounts[index] ?? 0)
                : (counts.get(row.sectionId) ?? 0)
            ),
            toSectionCourseListRow
          )
        )
      )
    )
  );
};

const readProgramAdviserList = async (db: DatabaseClient) =>
  await db.adviserAssignment.findMany({
    orderBy: [{ termId: "desc" }, { programId: "asc" }],
    select: {
      adviser: { select: { name: true } },
      adviserId: true,
      program: { select: { id: true, name: true, slug: true } },
      slug: true,
      term: { select: { slug: true } },
      termId: true,
    },
    where: { programId: { not: null }, sectionId: null, status: "active" },
  });

const readAdviserScope = async (db: DatabaseClient, adviserId: string) => {
  const id = toBigIntId(adviserId);

  if (id === null) {
    return [];
  }

  const rows = await db.adviserAssignment.findMany({
    select: {
      program: { select: { slug: true } },
      section: {
        select: {
          program: { select: { slug: true } },
          slug: true,
        },
      },
      sectionId: true,
      term: { select: { slug: true } },
    },
    where: { adviserId: id, revokedAt: null, status: "active" },
  });

  return rows
    .map((row) => ({
      programCode: row.program?.slug ?? row.section?.program.slug ?? "",
      sectionId: row.sectionId === null ? null : (row.section?.slug ?? null),
      termCode: row.term.slug,
    }))
    .filter((row) => row.programCode !== "" && row.termCode !== "");
};

const readStudentAcademicScope = async (
  db: DatabaseClient,
  studentId: string
) => {
  const id = toBigIntId(studentId);

  if (id === null) {
    return [];
  }

  const rows = await db.enrollment.findMany({
    select: {
      program: { select: { slug: true } },
      section: { select: { slug: true } },
      term: { select: { slug: true } },
    },
    where: { studentId: id },
  });

  return rows.map((row) => ({
    programCode: row.program.slug,
    sectionId: row.section?.slug ?? null,
    termCode: row.term.slug,
  }));
};

const setProgramHoursTargetInTransaction = async (
  tx: Tx,
  input: Parameters<Contract["setProgramHoursTarget"]>[0]
) => {
  const programRow = await tx.program.findFirst({
    select: programSelect,
    where: { slug: input.id },
  });

  if (programRow === null) {
    throw academicsNotFoundError("program");
  }

  const programResult = decodeRowResult(programRecordSchema, programRow);

  if (Result.isFailure(programResult)) {
    return Result.fail(programResult.failure);
  }

  const program = programResult.success;

  if (input.actorRole !== "admin") {
    throw academicsForbiddenError("action_not_allowed");
  }

  const updatedRow = await tx.program.update({
    data: {
      requiredHoursDefault: Math.round(input.minutes / 60),
      updatedById: toBigIntId(input.actorId),
    },
    select: programSelect,
    where: { id: program.id },
  });

  const updatedResult = decodeRowResult(programRecordSchema, updatedRow);

  if (Result.isFailure(updatedResult)) {
    return Result.fail(updatedResult.failure);
  }

  const updated = updatedResult.success;

  return Result.map(toProgramRow(updated), (value) =>
    audited(value, [
      {
        action: "program.hours_target",
        actorId: input.actorId,
        actorRole: input.actorRole,
        metadata: {
          fromMinutes: program.requiredHoursDefault * 60,
          toMinutes: input.minutes,
        },
        outcome: "done",
        targetId: updated.slug,
        targetType: "program",
      },
    ])
  );
};

const setProgramOjtStartSlugInTransaction = async (
  tx: Tx,
  input: Parameters<Contract["setProgramOjtStart"]>[0]
) => {
  const programRow = await tx.program.findFirst({
    where: { slug: input.id },
  });

  if (programRow === null) {
    throw academicsNotFoundError("program_unknown");
  }

  const programResult = decodeRowResult(programLookupSchema, programRow);

  if (Result.isFailure(programResult)) {
    return Result.fail(programResult.failure);
  }

  const program = programResult.success;

  if (input.ojtStartYear !== 3 && input.ojtStartYear !== 4) {
    throw academicsValidationError("ojt_start_year_invalid");
  }

  const updatedRow = await tx.program.update({
    data: {
      ojtStartYear: input.ojtStartYear,
      updatedById: toBigIntId(input.actorId),
    },
    where: { id: program.id },
  });

  const updatedResult = decodeRowResult(slugRowSchema, updatedRow);

  if (Result.isFailure(updatedResult)) {
    return Result.fail(updatedResult.failure);
  }

  const updated = updatedResult.success;

  return Result.succeed(
    audited(updated.slug, [
      {
        action: "program.ojt_start_changed",
        actorId: input.actorId,
        actorRole: input.actorRole,
        outcome: "done",
        targetId: updated.slug,
        targetType: "program",
      },
    ])
  );
};

const createAcademicsRepositoryFor = (db: DatabaseClient) =>
  ({
    archiveSection: (input) =>
      dbResultCall(
        "archive_section",
        async () =>
          await runWithClient(
            db,
            async (tx) => await archiveSectionInTransaction(tx, input)
          )
      ).pipe(
        Effect.flatMap((outcome) =>
          auditedDetail(outcome, loadSectionDetail(db, outcome.value))
        )
      ),

    archiveSectionCourse: (input) =>
      dbResultCall(
        "archive_section_course",
        async () =>
          await runWithClient(
            db,
            async (tx) => await archiveSectionCourseInTransaction(tx, input)
          )
      ).pipe(
        Effect.flatMap((outcome) =>
          auditedDetail(outcome, loadSectionCourseDetail(db, outcome.value))
        )
      ),

    archiveTerm: (input) =>
      dbResultCall(
        "archive_term",
        async () =>
          await runWithClient(
            db,
            async (tx) => await archiveTermInTransaction(tx, input)
          )
      ).pipe(
        Effect.flatMap((outcome) =>
          auditedDetail(outcome, loadTermDetail(db, outcome.value))
        )
      ),

    assignSectionCourse: (input) =>
      dbResultCall(
        "assign_section_course",
        async () =>
          await runWithClient(
            db,
            async (tx) => await assignSectionCourseInTransaction(tx, input)
          )
      ),

    auditFor: (targetType, targetId) =>
      dbResultCall("read_audit", async () => {
        const numeric = isNumericId(targetId) ? toBigIntId(targetId) : null;

        const rows = await db.auditLog.findMany({
          orderBy: { createdAt: "desc" },
          take: 20,
          where: {
            entityType: targetType,
            ...(numeric === null
              ? { entitySlug: targetId }
              : { entityId: numeric }),
          },
        });

        return Result.map(
          Result.all(
            rows.map((rowInput) => decodeRowResult(auditRowSchema, rowInput))
          ),
          (decoded) =>
            decoded.map((row) => {
              const mapped = toAuditRow(row);

              return {
                action: mapped.action,
                actorId: mapped.actorId,
                actorRole: mapped.actorRole,
                createdAt: mapped.createdAt,
                id: mapped.id,
                outcome: mapped.outcome,
                reason: mapped.reason,
                targetId: mapped.targetId,
                targetType: mapped.targetType,
              };
            })
        );
      }),

    createSection: (input) =>
      dbResultCall(
        "create_section",
        async () =>
          await runWithClient(
            db,
            async (tx) => await createSectionInTransaction(tx, input)
          ),
        "section_code_exists"
      ).pipe(
        Effect.flatMap((outcome) =>
          auditedDetail(outcome, loadSectionDetail(db, outcome.value))
        )
      ),

    createSectionCourse: (input) =>
      dbResultCall(
        "create_section_course",
        async () =>
          await runWithClient(
            db,
            async (tx) => await createSectionCourseInTransaction(tx, input)
          ),
        "program_adviser_exists"
      ).pipe(
        Effect.flatMap((outcome) =>
          auditedDetail(outcome, loadSectionCourseDetail(db, outcome.value))
        )
      ),

    assignProgramAdviser: (input) =>
      dbResultCall(
        "assign_program_adviser",
        async () =>
          await runWithClient(
            db,
            async (tx) => await assignProgramAdviserInTransaction(tx, input)
          ),
        "program_adviser_exists"
      ).pipe(
        Effect.flatMap((outcome) =>
          auditedDetail(outcome, loadSectionCourseDetail(db, outcome.value))
        )
      ),

    adviserScopeFor: (adviserId) =>
      dbResultCall("read_adviser_scope", async () =>
        Result.succeed(await readAdviserScope(db, adviserId))
      ),

    studentAcademicScopeFor: (studentId) =>
      dbResultCall("authorize", async () =>
        Result.succeed(await readStudentAcademicScope(db, studentId))
      ),

    operationalRows: (term, kind) =>
      dbResultCall(
        kind === "enrollments" ? "list_enrollments" : "list_program_advisers",
        async () => {
          const scope = { slug: term, archivedAt: null };

          if (kind === "enrollments") {
            const rows = await db.enrollment.findMany({
              where: {
                term: scope,
                status: "enrolled",
                student: { role: "student", archivedAt: null },
              },
              select: {
                student: {
                  select: {
                    name: true,
                    studentProfile: { select: { studentId: true } },
                  },
                },
                program: { select: { name: true } },
                section: { select: { generatedName: true } },
                yearLevel: true,
              },
              orderBy: [{ student: { name: "asc" } }, { id: "asc" }],
            });

            return Result.succeed(
              rows.map((row) => [
                row.student.studentProfile?.studentId ?? "",
                row.student.name,
                row.program.name,
                String(row.yearLevel),
                row.section?.generatedName ?? "",
              ])
            );
          }

          const rows = await db.adviserAssignment.findMany({
            where: {
              term: scope,
              status: "active",
              revokedAt: null,
              programId: { not: null },
              sectionId: null,
              yearLevel: null,
              adviser: { role: "adviser", archivedAt: null },
            },
            select: {
              adviser: { select: { name: true } },
              program: { select: { name: true, abbreviation: true } },
            },
            orderBy: [{ program: { name: "asc" } }, { id: "asc" }],
          });

          return Result.succeed(
            rows.map((row) => [
              row.program?.abbreviation ?? "",
              row.program?.name ?? "",
              row.adviser.name,
            ])
          );
        }
      ),
    listProgramAdvisers: dbResultCall("list_program_advisers", async () => {
      const rows = await readProgramAdviserList(db);

      const studentCounts = await Promise.all(
        rows.map(async (row) =>
          row.program === null
            ? 0
            : await db.enrollment.count({
                where: {
                  programId: row.program.id,
                  status: "enrolled",
                  termId: row.termId,
                },
              })
        )
      );

      return Result.succeed(
        rows.map((row, index) => ({
          adviserId: String(row.adviserId),
          adviserName: row.adviser.name,
          id: row.slug,
          programCode: row.program?.slug ?? "",
          programName: row.program?.name ?? "",
          studentCount: studentCounts[index] ?? 0,
          termCode: row.term.slug,
        }))
      );
    }),

    createTerm: (input) =>
      dbResultCall(
        "create_term",
        async () =>
          await runWithClient(
            db,
            async (tx) => await createTermInTransaction(tx, input)
          ),
        "term_code_exists"
      ).pipe(
        Effect.flatMap((outcome) =>
          auditedDetail(outcome, loadTermDetail(db, outcome.value))
        )
      ),

    findActiveTerm: Effect.flatMap(
      Effect.tryPromise({
        catch: (cause: unknown) => asAcademicsError(cause, "get_active_term"),
        try: async () =>
          await db.academicTerm.findFirst({
            orderBy: { startDate: "desc" },
            select: termSelect,
            where: { archivedAt: null, status: "active" },
          }),
      }),
      (row) =>
        row === null
          ? Effect.succeed(null)
          : Effect.flatMap(
              decodeRowEffect(termRecordSchema, row, (cause) =>
                asAcademicsError(cause, "get_active_term")
              ),
              (record) =>
                decode(
                  "get_active_term",
                  Result.map(toTermRow(row), (detail) => ({
                    ...detail,
                    createdAt: record.createdAt,
                    updatedAt: record.updatedAt,
                  }))
                )
            )
    ),

    getSection: (id) =>
      dbResultCall("read_section", async () => await readSectionDetail(db, id)),

    getSectionCourse: (id) =>
      dbResultCall(
        "read_section_course",
        async () => await readSectionCourseDetail(db, id)
      ),

    getTerm: (id) =>
      dbResultCall("read_term", async () => await readTermDetail(db, id)),

    listAdvisers: dbResultCall("list_advisers", async () => {
      const rows = await db.user.findMany({
        orderBy: { name: "asc" },
        select: { email: true, id: true, name: true },
        where: { archivedAt: null, role: "adviser", status: "active" },
      });

      return Result.map(
        Result.all(
          rows.map((rowInput) =>
            decodeRowResult(adviserOptionRowSchema, rowInput)
          )
        ),
        (decoded) =>
          decoded.map((row) => ({
            email: row.email,
            id: String(row.id),
            name: row.name,
          }))
      );
    }),

    listCourses: dbResultCall("list_courses", async () => {
      const programs = await db.program.findMany({
        orderBy: { slug: "asc" },
        select: programSelect,
        where: inactiveProgramWhere,
      });

      const counts = await Promise.all(
        programs.map(
          async (program) => await livePlacementCountFor(db, program.id)
        )
      );

      return Result.all(
        programs.map((program, index) =>
          toCourseRow(program, counts[index] ?? 0)
        )
      );
    }),

    listPrograms: dbResultCall("list_programs", async () => {
      const rows = await db.program.findMany({
        orderBy: { slug: "asc" },
        select: programSelect,
        where: inactiveProgramWhere,
      });

      return Result.all(rows.map(toProgramRow));
    }),

    listSectionCourses: (filter) =>
      dbResultCall(
        "list_section_courses",
        async () => await readSectionCourseList(db, filter.search)
      ),

    listSections: (filter) =>
      dbResultCall("list_sections", async () => {
        const search = filter.search.trim();

        const where: Prisma.SectionWhereInput = {
          archivedAt: archivedWhere(filter.archive),
        };

        if (search.length > 0) {
          where.OR = [
            {
              generatedName: { contains: search, mode: "insensitive" },
            },
            {
              program: {
                OR: [
                  { name: { contains: search, mode: "insensitive" } },
                  { slug: { contains: search, mode: "insensitive" } },
                  {
                    abbreviation: {
                      contains: search,
                      mode: "insensitive",
                    },
                  },
                ],
              },
            },
            {
              term: {
                OR: [
                  { slug: { contains: search, mode: "insensitive" } },
                  {
                    academicYear: { contains: search, mode: "insensitive" },
                  },
                ],
              },
            },
          ];
        }

        if (filter.programCode.trim().length > 0) {
          const code = filter.programCode.trim();
          where.program = {
            OR: [
              { slug: code.toLowerCase() },
              { abbreviation: { equals: code, mode: "insensitive" } },
            ],
          };
        }

        if (filter.termCode.trim().length > 0) {
          where.term = {
            OR: [
              { slug: filter.termCode.trim() },
              { academicYear: filter.termCode.trim() },
            ],
          };
        }

        const rows = await db.section.findMany({
          orderBy: { generatedName: "asc" },
          select: sectionSelect,
          take: 100,
          where,
        });

        return Result.all(rows.map(toSectionRow));
      }),

    listTermRanges: dbResultCall("list_term_ranges", async () => {
      const institutionResult = await ensureInstitution(db);

      if (Result.isFailure(institutionResult)) {
        return Result.fail(institutionResult.failure);
      }

      const rows = await db.academicTerm.findMany({
        orderBy: { startDate: "desc" },
        select: { endDate: true, id: true, slug: true, startDate: true },
        where: { institutionId: institutionResult.success.id },
      });

      return Result.map(
        Result.all(
          rows.map((rowInput) => decodeRowResult(termRangeRowSchema, rowInput))
        ),
        (decoded) =>
          decoded.map((row) => ({
            endsAt: dateKey(row.endDate),
            id: row.slug,
            startsAt: dateKey(row.startDate),
          }))
      );
    }),

    listTerms: (filter) =>
      dbResultCall("list_terms", async () => {
        const search = filter.search.trim();

        const where: Prisma.AcademicTermWhereInput = {
          archivedAt: archivedWhere(filter.archive),
        };

        if (search.length > 0) {
          where.OR = [
            { name: { contains: search, mode: "insensitive" } },
            { code: { contains: search, mode: "insensitive" } },
            { slug: { contains: search, mode: "insensitive" } },
            {
              academicYear: { contains: search, mode: "insensitive" },
            },
          ];
        }

        if (filter.state.length > 0 && filter.state !== "all") {
          where.status = termStatusToDb(filter.state);
        }

        const rows = await db.academicTerm.findMany({
          orderBy: { startDate: "desc" },
          select: termSelect,
          take: 100,
          where,
        });

        return Result.all(rows.map(toTermRow));
      }),

    readSchoolCalendar: dbResultCall("read_school_calendar", async () => {
      const terms = await db.academicTerm.findMany({
        select: { endDate: true, startDate: true },
        where: { archivedAt: null },
      });

      return Result.map(
        Result.all(
          terms.map((termInput) =>
            decodeRowResult(calendarTermRowSchema, termInput)
          )
        ),
        (decoded) => ({
          terms: decoded.map((term) => ({
            endsAt: term.endDate,
            startsAt: term.startDate,
          })),
        })
      );
    }),

    reassignAdviser: (input) =>
      dbResultCall(
        "reassign_adviser",
        async () =>
          await runWithClient(
            db,
            async (tx) => await reassignAdviserInTransaction(tx, input)
          )
      ).pipe(
        Effect.flatMap((outcome) =>
          auditedDetail(outcome, loadSectionCourseDetail(db, outcome.value))
        )
      ),

    restoreSection: (input) =>
      dbResultCall(
        "restore_section",
        async () =>
          await runWithClient(
            db,
            async (tx) => await restoreSectionInTransaction(tx, input)
          )
      ).pipe(
        Effect.flatMap((outcome) =>
          auditedDetail(outcome, loadSectionDetail(db, outcome.value))
        )
      ),

    restoreSectionCourse: (input) =>
      dbResultCall(
        "restore_section_course",
        async () =>
          await runWithClient(
            db,
            async (tx) => await restoreSectionCourseInTransaction(tx, input)
          )
      ).pipe(
        Effect.flatMap((outcome) =>
          auditedDetail(outcome, loadSectionCourseDetail(db, outcome.value))
        )
      ),

    restoreTerm: (input) =>
      dbResultCall(
        "restore_term",
        async () =>
          await runWithClient(
            db,
            async (tx) => await restoreTermInTransaction(tx, input)
          )
      ).pipe(
        Effect.flatMap((outcome) =>
          auditedDetail(outcome, loadTermDetail(db, outcome.value))
        )
      ),

    setProgramHoursTarget: (input) =>
      dbResultCall(
        "set_program_hours_target",
        async () =>
          await runWithClient(
            db,
            async (tx) => await setProgramHoursTargetInTransaction(tx, input)
          )
      ),

    setProgramOjtStart: (input) =>
      dbResultCall("set_program_ojt_start", async () => {
        const outcomeResult = await runWithClient(
          db,
          async (tx) => await setProgramOjtStartSlugInTransaction(tx, input)
        );

        if (Result.isFailure(outcomeResult)) {
          return Result.fail(outcomeResult.failure);
        }

        const outcome = outcomeResult.success;

        return Result.map(await readProgramRow(db, outcome.value), (value) =>
          audited(value, outcome.auditEvents)
        );
      }),

    setTermState: (input) =>
      setTermStateInTransaction(db, input).pipe(
        Effect.flatMap((outcome) =>
          auditedDetail(outcome, loadTermDetail(db, outcome.value))
        )
      ),

    updateCourseHours: (input) =>
      dbResultCall("update_course_hours", async () => {
        if (
          !Number.isInteger(input.hours) ||
          input.hours < 1 ||
          input.hours > 1000
        ) {
          throw academicsValidationError("course_hours_invalid");
        }

        const programResult = await runWithClient(db, async (tx) => {
          const foundResult = await findProgramByCode(tx, input.id);

          if (Result.isFailure(foundResult)) {
            return Result.fail(foundResult.failure);
          }

          const found = foundResult.success;

          if (found === null) {
            throw academicsNotFoundError("course");
          }

          const updatedRow = await tx.program.update({
            data: {
              requiredHoursDefault: input.hours,
              updatedById: toBigIntId(input.actorId),
            },
            select: programSelect,
            where: { id: found.id },
          });

          const updatedResult = decodeRowResult(
            programRecordSchema,
            updatedRow
          );

          if (Result.isFailure(updatedResult)) {
            return Result.fail(updatedResult.failure);
          }

          const updated = updatedResult.success;

          return Result.succeed(
            audited(updated, [
              {
                action: "course.hours",
                actorId: input.actorId,
                actorRole: input.actorRole,
                metadata: {
                  courseCode: COURSE_CODE,
                  defaultHours: input.hours,
                },
                outcome: "done",
                targetId: updated.slug,
                targetType: "program",
              },
            ])
          );
        });

        if (Result.isFailure(programResult)) {
          return Result.fail(programResult.failure);
        }

        const outcome = programResult.success;
        const live = await livePlacementCountFor(db, outcome.value.id);

        return Result.map(toCourseRow(outcome.value, live), (value) =>
          audited(value, outcome.auditEvents)
        );
      }),

    updateSection: (input) =>
      dbResultCall(
        "update_section",
        async () =>
          await runWithClient(
            db,
            async (tx) => await updateSectionInTransaction(tx, input)
          )
      ).pipe(
        Effect.flatMap((outcome) =>
          auditedDetail(outcome, loadSectionDetail(db, outcome.value))
        )
      ),

    updateTerm: (input) =>
      dbResultCall(
        "update_term",
        async () =>
          await runWithClient(
            db,
            async (tx) => await updateTermInTransaction(tx, input)
          )
      ).pipe(
        Effect.flatMap((outcome) =>
          auditedDetail(outcome, loadTermDetail(db, outcome.value))
        )
      ),
  }) satisfies Contract;

const runOnRepository = <A, E>(
  use: (repository: AcademicsRepositoryContract) => Effect.Effect<A, E>
) => withActiveDatabase((db) => use(createAcademicsRepositoryFor(db)));

export const createPrismaAcademicsRepository = () => {
  const repository: AcademicsRepositoryContract = {
    archiveSection: (input) =>
      runOnRepository((repo) => repo.archiveSection(input)),
    archiveSectionCourse: (input) =>
      runOnRepository((repo) => repo.archiveSectionCourse(input)),
    archiveTerm: (input) => runOnRepository((repo) => repo.archiveTerm(input)),
    assignProgramAdviser: (input) =>
      runOnRepository((repo) => repo.assignProgramAdviser(input)),
    assignSectionCourse: (input) =>
      runOnRepository((repo) => repo.assignSectionCourse(input)),
    adviserScopeFor: (adviserId) =>
      runOnRepository((repo) => repo.adviserScopeFor(adviserId)),
    studentAcademicScopeFor: (studentId) =>
      runOnRepository((repo) => repo.studentAcademicScopeFor(studentId)),
    auditFor: (targetType, targetId) =>
      runOnRepository((repo) => repo.auditFor(targetType, targetId)),
    createSection: (input) =>
      runOnRepository((repo) => repo.createSection(input)),
    createSectionCourse: (input) =>
      runOnRepository((repo) => repo.createSectionCourse(input)),
    createTerm: (input) => runOnRepository((repo) => repo.createTerm(input)),
    findActiveTerm: runOnRepository((repo) => repo.findActiveTerm),
    getSection: (id) => runOnRepository((repo) => repo.getSection(id)),
    getSectionCourse: (id) =>
      runOnRepository((repo) => repo.getSectionCourse(id)),
    getTerm: (id) => runOnRepository((repo) => repo.getTerm(id)),
    listAdvisers: runOnRepository((repo) => repo.listAdvisers),
    listCourses: runOnRepository((repo) => repo.listCourses),
    operationalRows: (term, kind) =>
      runOnRepository((repo) => repo.operationalRows(term, kind)),
    listProgramAdvisers: runOnRepository((repo) => repo.listProgramAdvisers),
    listPrograms: runOnRepository((repo) => repo.listPrograms),
    listSectionCourses: (filter) =>
      runOnRepository((repo) => repo.listSectionCourses(filter)),
    listSections: (filter) =>
      runOnRepository((repo) => repo.listSections(filter)),
    listTermRanges: runOnRepository((repo) => repo.listTermRanges),
    listTerms: (filter) => runOnRepository((repo) => repo.listTerms(filter)),
    readSchoolCalendar: runOnRepository((repo) => repo.readSchoolCalendar),
    reassignAdviser: (input) =>
      runOnRepository((repo) => repo.reassignAdviser(input)),
    restoreSection: (input) =>
      runOnRepository((repo) => repo.restoreSection(input)),
    restoreSectionCourse: (input) =>
      runOnRepository((repo) => repo.restoreSectionCourse(input)),
    restoreTerm: (input) => runOnRepository((repo) => repo.restoreTerm(input)),
    setProgramHoursTarget: (input) =>
      runOnRepository((repo) => repo.setProgramHoursTarget(input)),
    setProgramOjtStart: (input) =>
      runOnRepository((repo) => repo.setProgramOjtStart(input)),
    setTermState: (input) =>
      runOnRepository((repo) => repo.setTermState(input)),
    updateCourseHours: (input) =>
      runOnRepository((repo) => repo.updateCourseHours(input)),
    updateSection: (input) =>
      runOnRepository((repo) => repo.updateSection(input)),
    updateTerm: (input) => runOnRepository((repo) => repo.updateTerm(input)),
  };

  return repository;
};
