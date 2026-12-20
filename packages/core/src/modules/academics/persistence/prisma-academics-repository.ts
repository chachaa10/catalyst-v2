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
} from "@core/modules/academics/application/ports/academics-repository";
import { PROGRAMS } from "@core/modules/academics/catalog";
import {
  normalizeSectionCode,
  sectionCodeFor,
  sectionYearLevel,
  termsOverlap,
} from "@core/modules/academics/domain/academics";
import { appendAuditRow, toAuditRow } from "@core/modules/audit/audit.public";
import { isNumericId, slugify, toBigIntId } from "@core/shared/keys";
import { decodeRow } from "@core/shared/persistence-row";
import { withActiveDatabase } from "@core/shared/transaction";
import type { DatabaseClient } from "@core/shared/transaction";
import { Effect } from "effect";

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

type Contract = typeof AcademicsRepository.Service;

type Client = DatabaseClient;

type Tx = DatabaseClient;

type ArchiveInput = Parameters<Contract["archiveTerm"]>[0];

type CreateSectionCourseInput = Parameters<Contract["createSectionCourse"]>[0];

type AssignSectionCourseInput = Parameters<Contract["assignSectionCourse"]>[0];

type ReassignAdviserInput = Parameters<Contract["reassignAdviser"]>[0];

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

const dbCall = <A>(
  reason: AcademicsDatabaseReason,
  run: () => Promise<A>,
  uniqueReason?: AcademicsConflictReason
) =>
  Effect.tryPromise({
    catch: (cause: unknown) =>
      uniqueReason === undefined
        ? asAcademicsError(cause, reason)
        : asAcademicsError(cause, reason, uniqueReason),
    try: run,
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

  return terms
    .map((term) => decodeRow(termOverlapSchema, term))
    .some((term) =>
      termsOverlap(
        dateKey(startsAt),
        dateKey(endsAt),
        dateKey(term.startDate),
        dateKey(term.endDate)
      )
    );
};

const ensureInstitution = async (client: Client) => {
  const bySlug = await client.institution.findFirst({
    where: { slug: "main" },
  });

  if (bySlug) {
    return decodeRow(institutionRowSchema, bySlug);
  }

  const existing = await client.institution.findFirst({
    orderBy: { id: "asc" },
  });

  if (existing) {
    return decodeRow(institutionRowSchema, existing);
  }

  const created = await client.institution.create({
    data: { name: INSTITUTION_NAME, slug: "main" },
  });

  return decodeRow(institutionRowSchema, created);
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
          update: { name: program.name },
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

  return program === null ? null : decodeRow(programLookupSchema, program);
};

const findTermByCode = async (client: Client, termCode: string) => {
  const code = termCode.trim();

  const bySlug = await client.academicTerm.findFirst({
    where: { archivedAt: null, slug: code },
  });

  if (bySlug) {
    return decodeRow(termLookupSchema, bySlug);
  }

  const byYear = await client.academicTerm.findFirst({
    where: { academicYear: code, archivedAt: null },
  });

  return byYear === null ? null : decodeRow(termLookupSchema, byYear);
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

  return user === null ? null : decodeRow(userLookupSchema, user);
};

const requireAdviser = async (client: Client, adviserId: string) => {
  const user = await findUserByIdOrSlug(client, adviserId);

  if (!user) {
    throw academicsNotFoundError("adviser");
  }

  if (user.archivedAt !== null || user.status !== "active") {
    throw academicsConflictError("adviser_inactive");
  }

  if (user.role !== "adviser") {
    throw academicsConflictError("adviser_role");
  }

  return user;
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

const toTermRow = (recordInput: TermRecord) => {
  const record = decodeRow(termRecordSchema, recordInput);

  return {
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
  };
};

const toTermDetail = (recordInput: TermRecord) => {
  const record = decodeRow(termRecordSchema, recordInput);

  return {
    ...toTermRow(record),
    createdAt: record.createdAt,
    updatedAt: record.updatedAt,
  };
};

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

const toProgramRow = (recordInput: ProgramRecord) => {
  const record = decodeRow(programRecordSchema, recordInput);

  return {
    abbreviation: record.abbreviation,
    code: record.slug,
    id: record.slug,
    name: record.name,
    ojtStartYear: record.ojtStartYear,
    ojtTargetMinutes: record.requiredHoursDefault * 60,
    sectionCount: record._count.sections,
    studentCount: record._count.enrollments,
  };
};

const toCourseRow = (
  programInput: { name: string; requiredHoursDefault: number; slug: string },
  livePlacementCount: number
) => {
  const program = decodeRow(programCourseSchema, programInput);

  return {
    code: COURSE_CODE,
    defaultHours: program.requiredHoursDefault,
    id: program.slug,
    livePlacementCount,
    name: COURSE_NAME,
    programCode: program.slug,
    programName: program.name,
  };
};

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

const toSectionRow = (recordInput: SectionRecord) => {
  const record = decodeRow(sectionRecordSchema, recordInput);

  return {
    archivedAt: record.archivedAt,
    code: record.generatedName,
    courseCount: record._count.adviserAssignments,
    id: record.slug,
    programCode: record.program.slug,
    programName: record.program.name,
    studentCount: record._count.enrollments,
    termCode: record.term.slug,
    termId: record.term.slug,
  };
};

const assignmentSelect = {
  adviser: { select: { id: true, name: true } },
  adviserId: true,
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

const coursePartsFor = (
  recordInput: AssignmentRecord,
  studentCount: number
) => {
  const record = decodeRow(assignmentRecordSchema, recordInput);

  return {
    adviserId: record.adviserId,
    adviserName: record.adviser.name,
    archivedAt: record.status === "revoked" ? record.revokedAt : null,
    programCode: record.section?.program.slug ?? "",
    sectionCode: record.section?.generatedName ?? "",
    sectionId: record.section?.slug ?? "",
    slug: record.slug,
    studentCount,
    termCode: record.section?.term.slug ?? record.term.slug,
  };
};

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

  return rows.map((rowInput) => {
    const row = decodeRow(rosterRowSchema, rowInput);

    return {
      name: row.student.name,
      studentId: row.student.studentProfile?.studentId ?? "",
    };
  });
};

const readTermDetail = async (db: DatabaseClient, slug: string) => {
  const row = await db.academicTerm.findFirst({
    select: termSelect,
    where: { slug },
  });

  return row === null ? null : toTermDetail(row);
};

const loadTermDetail = (db: DatabaseClient, slug: string) =>
  dbCall("read_term", async () => {
    const row = await readTermDetail(db, slug);

    if (row === null) {
      throw academicsNotFoundError("term");
    }

    return row;
  });

const readSectionDetail = async (db: DatabaseClient, slug: string) => {
  const row = await db.section.findFirst({
    select: sectionSelect,
    where: { slug },
  });

  if (row === null) {
    return null;
  }

  const [assignments, students] = await Promise.all([
    db.adviserAssignment.findMany({
      select: assignmentSelect,
      where: { sectionId: row.id, status: "active" },
    }),
    rosterForSection(db, row.id),
  ]);

  return {
    ...toSectionRow(row),
    courses: assignments.map((assignment) =>
      toSectionCourseRow(coursePartsFor(assignment, students.length))
    ),
    students,
  };
};

const loadSectionDetail = (db: DatabaseClient, slug: string) =>
  dbCall("read_section", async () => {
    const row = await readSectionDetail(db, slug);

    if (row === null) {
      throw academicsNotFoundError("section");
    }

    return row;
  });

const readSectionCourseDetail = async (db: DatabaseClient, slug: string) => {
  const row = await db.adviserAssignment.findFirst({
    select: assignmentSelect,
    where: { slug },
  });

  if (row === null) {
    return null;
  }

  const students =
    row.sectionId === null ? [] : await rosterForSection(db, row.sectionId);

  return {
    ...toSectionCourseListRow(coursePartsFor(row, students.length)),
    students,
  };
};

const loadSectionCourseDetail = (db: DatabaseClient, slug: string) =>
  dbCall("read_section_course", async () => {
    const row = await readSectionCourseDetail(db, slug);

    if (row === null) {
      throw academicsNotFoundError("section_course");
    }

    return row;
  });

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
  const institution = await ensureInstitution(tx);
  const slug = termSlugFor(input.code, input.name);
  const parts = parseTermParts(input.code, input.name);

  const duplicate = await tx.academicTerm.findFirst({
    where: { slug },
  });

  if (duplicate) {
    throw academicsConflictError("term_code_exists");
  }

  if (
    await overlappingTermExists(
      tx,
      institution.id,
      input.startsAt,
      input.endsAt
    )
  ) {
    throw academicsConflictError("term_overlap");
  }

  const status = termStatusToDb(input.state);

  if (status === "active") {
    const active = await tx.academicTerm.findFirst({
      where: {
        archivedAt: null,
        institutionId: institution.id,
        status: "active",
      },
    });

    if (active) {
      throw academicsConflictError("active_term_exists");
    }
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
      status,
      updatedById: toBigIntId(input.actorId),
    },
  });

  const created = decodeRow(slugRowSchema, term);

  await appendAuditRow(tx, {
    action: "term.create",
    actorId: input.actorId,
    actorRole: input.actorRole,
    outcome: "done",
    targetId: created.slug,
    targetType: "academic_term",
  });

  return created.slug;
};

const findTermBySlugTx = async (tx: Tx, slug: string) => {
  const term = await tx.academicTerm.findFirst({ where: { slug } });

  if (term === null) {
    throw academicsNotFoundError("term_unknown");
  }

  return decodeRow(termStateSchema, term);
};

const setTermStateInTransaction = async (
  tx: Tx,
  input: Parameters<Contract["setTermState"]>[0]
) => {
  const term = await findTermBySlugTx(tx, input.id);

  if (term.archivedAt !== null) {
    throw academicsConflictError("term_archived");
  }

  const current = termStateToDomain(term.status);
  const allowed = allowedTransitionsFor(current);

  if (!allowed.includes(input.state)) {
    throw academicsConflictError("term_transition_invalid", {
      from: current,
      to: input.state,
    });
  }

  if (input.state === "active") {
    const active = await tx.academicTerm.findFirst({
      where: {
        archivedAt: null,
        institutionId: term.institutionId,
        NOT: { id: term.id },
        status: "active",
      },
    });

    if (active) {
      throw academicsConflictError("active_term_exists_close");
    }
  }

  const updatedRow = await tx.academicTerm.update({
    data: {
      status: termStatusToDb(input.state),
      updatedById: toBigIntId(input.actorId),
    },
    where: { id: term.id },
  });

  const updated = decodeRow(slugRowSchema, updatedRow);

  await appendAuditRow(tx, {
    action: "term.state",
    actorId: input.actorId,
    actorRole: input.actorRole,
    outcome: "done",
    reason: input.note.length > 0 ? input.note : null,
    targetId: updated.slug,
    targetType: "academic_term",
  });

  return updated.slug;
};

const updateTermInTransaction = async (
  tx: Tx,
  input: Parameters<Contract["updateTerm"]>[0]
) => {
  const term = await findTermBySlugTx(tx, input.id);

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

  if (
    await overlappingTermExists(
      tx,
      term.institutionId,
      input.startsAt,
      input.endsAt,
      term.id
    )
  ) {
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

  const updated = decodeRow(slugRowSchema, updatedRow);

  await appendAuditRow(tx, {
    action: "term.update",
    actorId: input.actorId,
    actorRole: input.actorRole,
    outcome: "done",
    targetId: updated.slug,
    targetType: "academic_term",
  });

  return updated.slug;
};

const archiveTermInTransaction = async (tx: Tx, input: ArchiveInput) => {
  const term = await findTermBySlugTx(tx, input.id);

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

  const updated = decodeRow(slugRowSchema, updatedRow);

  await appendAuditRow(tx, {
    action: "term.archived",
    actorId: input.actorId,
    actorRole: input.actorRole,
    outcome: "done",
    reason: input.reason.length > 0 ? input.reason : null,
    targetId: updated.slug,
    targetType: "academic_term",
  });

  return updated.slug;
};

const restoreTermInTransaction = async (tx: Tx, input: ArchiveInput) => {
  const term = await findTermBySlugTx(tx, input.id);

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

  const updated = decodeRow(slugRowSchema, updatedRow);

  await appendAuditRow(tx, {
    action: "term.restored",
    actorId: input.actorId,
    actorRole: input.actorRole,
    outcome: "done",
    reason: input.reason.length > 0 ? input.reason : null,
    targetId: updated.slug,
    targetType: "academic_term",
  });

  return updated.slug;
};

const createSectionInTransaction = async (
  tx: Tx,
  input: Parameters<Contract["createSection"]>[0]
) => {
  const institution = await ensureInstitution(tx);
  await ensurePrograms(tx, institution.id);
  const program = await findProgramByCode(tx, input.programCode);

  if (program === null) {
    throw academicsNotFoundError("program_unknown");
  }

  const term = await findTermByCode(tx, input.termCode);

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

  const section = decodeRow(slugRowSchema, sectionRow);

  await appendAuditRow(tx, {
    action: "section.create",
    actorId: input.actorId,
    actorRole: "admin",
    outcome: "done",
    targetId: section.slug,
    targetType: "section",
  });

  return section.slug;
};

const findSectionBySlugTx = async (tx: Tx, slug: string) => {
  const section = await tx.section.findFirst({
    include: { program: true, term: true },
    where: { slug },
  });

  if (section === null) {
    throw academicsNotFoundError("section_unknown");
  }

  return decodeRow(sectionTxSchema, section);
};

const updateSectionInTransaction = async (
  tx: Tx,
  input: Parameters<Contract["updateSection"]>[0]
) => {
  const section = await findSectionBySlugTx(tx, input.id);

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
  await appendAuditRow(tx, {
    action: "section.update",
    actorId: input.actorId,
    actorRole: input.actorRole,
    outcome: "done",
    targetId: section.slug,
    targetType: "section",
  });

  return section.slug;
};

const archiveSectionInTransaction = async (tx: Tx, input: ArchiveInput) => {
  const section = await findSectionBySlugTx(tx, input.id);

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
  await appendAuditRow(tx, {
    action: "section.archived",
    actorId: input.actorId,
    actorRole: input.actorRole,
    outcome: "done",
    reason: input.reason.length > 0 ? input.reason : null,
    targetId: section.slug,
    targetType: "section",
  });

  return section.slug;
};

const restoreSectionInTransaction = async (tx: Tx, input: ArchiveInput) => {
  const section = await findSectionBySlugTx(tx, input.id);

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
  await appendAuditRow(tx, {
    action: "section.restored",
    actorId: input.actorId,
    actorRole: input.actorRole,
    outcome: "done",
    reason: input.reason.length > 0 ? input.reason : null,
    targetId: section.slug,
    targetType: "section",
  });

  return section.slug;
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

  return decodeRow(txAssignmentSchema, row);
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

  const section = decodeRow(sectionLookupSchema, sectionRow);

  if (section.archivedAt !== null) {
    throw academicsConflictError("section_archived");
  }

  if (input.courseCode.trim().toUpperCase() !== COURSE_CODE) {
    throw academicsNotFoundError("course");
  }

  const adviser = await requireAdviser(tx, input.adviserId);

  const existing = await tx.adviserAssignment.findFirst({
    where: {
      adviserId: adviser.id,
      sectionId: section.id,
      status: "active",
    },
  });

  if (existing) {
    return decodeRow(slugRowSchema, existing).slug;
  }

  const createdRow = await tx.adviserAssignment.create({
    data: {
      adviserId: adviser.id,
      assignedById: actorBigInt(input.actorId),
      programId: section.programId,
      sectionId: section.id,
      slug: randomUUID(),
      status: "active",
      termId: section.termId,
      yearLevel: section.yearLevel,
    },
  });

  const created = decodeRow(slugRowSchema, createdRow);

  await appendAuditRow(tx, {
    action: "section_course.created",
    actorId: input.actorId,
    actorRole: "admin",
    metadata: { courseCode: COURSE_CODE, sectionId: section.slug },
    outcome: "done",
    targetId: created.slug,
    targetType: "adviser_assignment",
  });

  return created.slug;
};

const reassignAdviserInTransaction = async (
  tx: Tx,
  input: ReassignAdviserInput
) => {
  const existing = await findAssignmentBySlugTx(tx, input.id);

  if (existing.status === "revoked") {
    throw academicsConflictError("section_course_archived");
  }

  if (existing.sectionId === null) {
    throw academicsNotFoundError("section_course_unknown");
  }

  const adviser = await requireAdviser(tx, input.adviserId);

  if (adviser.id === existing.adviserId) {
    return existing.slug;
  }

  await tx.adviserAssignment.update({
    data: { status: "superseded" },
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

  const created = decodeRow(slugRowSchema, createdRow);

  await appendAuditRow(tx, {
    action: "section_course.adviser_changed",
    actorId: input.actorId,
    actorRole: "admin",
    metadata: { previousAssignmentId: existing.slug },
    outcome: "done",
    reason: input.reason.length > 0 ? input.reason : null,
    targetId: created.slug,
    targetType: "adviser_assignment",
  });

  return created.slug;
};

const archiveSectionCourseInTransaction = async (
  tx: Tx,
  input: ArchiveInput
) => {
  const existing = await findAssignmentBySlugTx(tx, input.id);

  if (existing.status === "revoked") {
    throw academicsConflictError("section_course_already_archived");
  }

  if (existing.sectionId !== null) {
    const [enrollments, placements] = await Promise.all([
      tx.enrollment.count({
        where: { sectionId: existing.sectionId, status: "enrolled" },
      }),
      tx.placement.count({
        where: { sectionId: existing.sectionId, status: "active" },
      }),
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
  await appendAuditRow(tx, {
    action: "section_course.archived",
    actorId: input.actorId,
    actorRole: input.actorRole,
    outcome: "done",
    reason: input.reason.length > 0 ? input.reason : null,
    targetId: existing.slug,
    targetType: "adviser_assignment",
  });

  return existing.slug;
};

const restoreSectionCourseInTransaction = async (
  tx: Tx,
  input: ArchiveInput
) => {
  const existing = await findAssignmentBySlugTx(tx, input.id);

  if (existing.status !== "revoked") {
    throw academicsConflictError("section_course_not_archived");
  }

  if (existing.section?.archivedAt !== null && existing.section !== null) {
    throw academicsConflictError("section_restore_first");
  }

  await tx.adviserAssignment.update({
    data: { revokeReason: null, revokedAt: null, status: "active" },
    where: { id: existing.id },
  });
  await appendAuditRow(tx, {
    action: "section_course.restored",
    actorId: input.actorId,
    actorRole: input.actorRole,
    outcome: "done",
    reason: input.reason.length > 0 ? input.reason : null,
    targetId: existing.slug,
    targetType: "adviser_assignment",
  });

  return existing.slug;
};

type TxAssignment = Awaited<ReturnType<typeof findAssignmentBySlugTx>>;

type TxSection = NonNullable<TxAssignment["section"]>;

const assignableSectionFor = (assignment: TxAssignment) => {
  if (assignment.status !== "active") {
    throw academicsConflictError("section_course_archived_plain");
  }

  if (assignment.section === null || assignment.sectionId === null) {
    throw academicsNotFoundError("section_course_unknown");
  }

  if (assignment.section.archivedAt !== null) {
    throw academicsConflictError("section_archived_plain");
  }

  if (assignment.section.term.archivedAt !== null) {
    throw academicsConflictError("term_archived_plain");
  }

  if (assignment.section.term.status !== "active") {
    throw academicsConflictError("section_course_inactive_term");
  }

  return assignment.section;
};

const requireStudent = async (tx: Tx, profileId: string) => {
  const student = await findUserByIdOrSlug(tx, profileId);

  if (student === null) {
    throw academicsNotFoundError("student");
  }

  return student;
};

type StudentRecord = Awaited<ReturnType<typeof requireStudent>>;

type EnrollmentRecord = Awaited<ReturnType<Tx["enrollment"]["findUnique"]>>;

const checkExistingEnrollment = (
  existingInput: EnrollmentRecord,
  section: TxSection
) => {
  if (existingInput === null) {
    return;
  }

  const existing = decodeRow(enrollmentLookupSchema, existingInput);

  if (existing.programId !== section.programId) {
    throw academicsConflictError("enrollment_program_mismatch");
  }

  if (existing.yearLevel !== section.yearLevel) {
    throw academicsConflictError("enrollment_year_mismatch");
  }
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
  const assignment = await findAssignmentBySlugTx(tx, input.sectionCourseId);
  const section = assignableSectionFor(assignment);
  const student = await requireStudent(tx, input.profileId);

  const existingRow = await tx.enrollment.findUnique({
    where: {
      studentId_termId: {
        studentId: student.id,
        termId: assignment.termId,
      },
    },
  });

  checkExistingEnrollment(existingRow, section);

  const existing =
    existingRow === null
      ? null
      : decodeRow(enrollmentLookupSchema, existingRow);

  if (
    existing?.sectionId === assignment.sectionId &&
    existing.status === "enrolled"
  ) {
    return enrollmentResultFor(
      existing.slug,
      existing.status,
      student,
      assignment
    );
  }

  await assertNoActivePlacement(tx, student.id);

  const enrollmentRow = await tx.enrollment.upsert({
    create: {
      programId: section.programId,
      sectionId: assignment.sectionId,
      slug: randomUUID(),
      status: "enrolled",
      studentId: student.id,
      termId: assignment.termId,
      yearLevel: section.yearLevel,
    },
    update: {
      endedAt: null,
      programId: section.program.id,
      sectionId: assignment.sectionId,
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

  const enrollment = decodeRow(enrollmentSavedSchema, enrollmentRow);

  await appendAuditRow(tx, {
    action: "course_enrollment.assigned",
    actorId: input.actorId,
    actorRole: "admin",
    metadata: { sectionCourseId: assignment.slug },
    outcome: "done",
    targetId: enrollment.slug,
    targetType: "enrollment",
  });

  return enrollmentResultFor(
    enrollment.slug,
    enrollment.status,
    student,
    assignment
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
    sectionId: { not: null },
    status: "active",
  };

  if (search.length === 0) {
    return where;
  }

  where.OR = [
    {
      section: {
        generatedName: { contains: search, mode: "insensitive" },
      },
    },
    {
      section: {
        program: {
          OR: [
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
    },
    {
      section: {
        term: {
          OR: [
            { slug: { contains: search, mode: "insensitive" } },
            {
              academicYear: {
                contains: search,
                mode: "insensitive",
              },
            },
          ],
        },
      },
    },
    ...(matchingAdviserIds.length > 0
      ? [{ adviserId: { in: matchingAdviserIds } }]
      : []),
  ];

  return where;
};

const enrollmentCountsFor = async (
  db: DatabaseClient,
  sectionIds: bigint[]
) => {
  if (sectionIds.length === 0) {
    return new Map<bigint | null, number>();
  }

  const grouped = await db.enrollment.groupBy({
    by: ["sectionId"],
    _count: { _all: true },
    where: { sectionId: { in: sectionIds }, status: "enrolled" },
  });

  return new Map(
    grouped
      .map((row) => decodeRow(enrollmentCountRowSchema, row))
      .map((row) => [row.sectionId, row._count._all])
  );
};

const readSectionCourseList = async (db: DatabaseClient, rawSearch: string) => {
  const search = rawSearch.trim();

  const matching =
    search.length === 0
      ? []
      : await db.user.findMany({
          select: { id: true },
          where: { name: { contains: search, mode: "insensitive" } },
        });

  const where = sectionCourseListWhere(
    search,
    matching.map((row) => decodeRow(idRowSchema, row).id)
  );

  const rows = await db.adviserAssignment.findMany({
    orderBy: { section: { generatedName: "asc" } },
    select: assignmentSelect,
    where,
  });

  const sectionIds = rows.flatMap((row) =>
    row.sectionId === null ? [] : [row.sectionId]
  );

  const counts = await enrollmentCountsFor(db, sectionIds);

  return rows.map((row) =>
    toSectionCourseListRow(coursePartsFor(row, counts.get(row.sectionId) ?? 0))
  );
};

const createAcademicsRepositoryFor = (db: DatabaseClient) =>
  ({
    archiveSection: (input) =>
      dbCall(
        "archive_section",
        async () =>
          await runWithClient(
            db,
            async (tx) => await archiveSectionInTransaction(tx, input)
          )
      ).pipe(Effect.flatMap((slug) => loadSectionDetail(db, slug))),

    archiveSectionCourse: (input) =>
      dbCall(
        "archive_section_course",
        async () =>
          await runWithClient(
            db,
            async (tx) => await archiveSectionCourseInTransaction(tx, input)
          )
      ).pipe(Effect.flatMap((slug) => loadSectionCourseDetail(db, slug))),

    archiveTerm: (input) =>
      dbCall(
        "archive_term",
        async () =>
          await runWithClient(
            db,
            async (tx) => await archiveTermInTransaction(tx, input)
          )
      ).pipe(Effect.flatMap((slug) => loadTermDetail(db, slug))),

    assignSectionCourse: (input) =>
      dbCall(
        "assign_section_course",
        async () =>
          await runWithClient(
            db,
            async (tx) => await assignSectionCourseInTransaction(tx, input)
          )
      ),

    auditFor: (targetType, targetId) =>
      dbCall("read_audit", async () => {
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

        return rows.map((rowInput) => {
          const row = decodeRow(auditRowSchema, rowInput);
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
        });
      }),

    createSection: (input) =>
      dbCall(
        "create_section",
        async () =>
          await runWithClient(
            db,
            async (tx) => await createSectionInTransaction(tx, input)
          ),
        "section_code_exists"
      ).pipe(Effect.flatMap((slug) => loadSectionDetail(db, slug))),

    createSectionCourse: (input) =>
      dbCall(
        "create_section_course",
        async () =>
          await runWithClient(
            db,
            async (tx) => await createSectionCourseInTransaction(tx, input)
          )
      ).pipe(Effect.flatMap((slug) => loadSectionCourseDetail(db, slug))),

    createTerm: (input) =>
      dbCall(
        "create_term",
        async () =>
          await runWithClient(
            db,
            async (tx) => await createTermInTransaction(tx, input)
          ),
        "term_code_exists"
      ).pipe(Effect.flatMap((slug) => loadTermDetail(db, slug))),

    findActiveTerm: dbCall("get_active_term", async () => {
      const row = await db.academicTerm.findFirst({
        orderBy: { startDate: "desc" },
        select: termSelect,
        where: { archivedAt: null, status: "active" },
      });

      return row === null ? null : toTermDetail(row);
    }),

    getSection: (id) =>
      dbCall("read_section", async () => await readSectionDetail(db, id)),

    getSectionCourse: (id) =>
      dbCall(
        "read_section_course",
        async () => await readSectionCourseDetail(db, id)
      ),

    getTerm: (id) =>
      dbCall("read_term", async () => await readTermDetail(db, id)),

    listAdvisers: dbCall("list_advisers", async () => {
      const rows = await db.user.findMany({
        orderBy: { name: "asc" },
        select: { email: true, id: true, name: true },
        where: { archivedAt: null, role: "adviser", status: "active" },
      });

      return rows.map((rowInput) => {
        const row = decodeRow(adviserOptionRowSchema, rowInput);

        return {
          email: row.email,
          id: String(row.id),
          name: row.name,
        };
      });
    }),

    listCourses: dbCall("list_courses", async () => {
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

      return programs.map((program, index) =>
        toCourseRow(program, counts[index] ?? 0)
      );
    }),

    listPrograms: dbCall("list_programs", async () => {
      const rows = await db.program.findMany({
        orderBy: { slug: "asc" },
        select: programSelect,
        where: inactiveProgramWhere,
      });

      return rows.map(toProgramRow);
    }),

    listSectionCourses: (filter) =>
      dbCall(
        "list_section_courses",
        async () => await readSectionCourseList(db, filter.search)
      ),

    listSections: (filter) =>
      dbCall("list_sections", async () => {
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

        return rows.map(toSectionRow);
      }),

    listTermRanges: dbCall("list_term_ranges", async () => {
      const institution = await ensureInstitution(db);

      const rows = await db.academicTerm.findMany({
        orderBy: { startDate: "desc" },
        select: { endDate: true, id: true, slug: true, startDate: true },
        where: { institutionId: institution.id },
      });

      return rows.map((rowInput) => {
        const row = decodeRow(termRangeRowSchema, rowInput);

        return {
          endsAt: dateKey(row.endDate),
          id: row.slug,
          startsAt: dateKey(row.startDate),
        };
      });
    }),

    listTerms: (filter) =>
      dbCall("list_terms", async () => {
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

        return rows.map(toTermRow);
      }),

    readSchoolCalendar: dbCall("read_school_calendar", async () => {
      const terms = await db.academicTerm.findMany({
        select: { endDate: true, startDate: true },
        where: { archivedAt: null },
      });

      return {
        terms: terms.map((termInput) => {
          const term = decodeRow(calendarTermRowSchema, termInput);

          return {
            endsAt: term.endDate,
            startsAt: term.startDate,
          };
        }),
      };
    }),

    reassignAdviser: (input) =>
      dbCall(
        "reassign_adviser",
        async () =>
          await runWithClient(
            db,
            async (tx) => await reassignAdviserInTransaction(tx, input)
          )
      ).pipe(Effect.flatMap((slug) => loadSectionCourseDetail(db, slug))),

    restoreSection: (input) =>
      dbCall(
        "restore_section",
        async () =>
          await runWithClient(
            db,
            async (tx) => await restoreSectionInTransaction(tx, input)
          )
      ).pipe(Effect.flatMap((slug) => loadSectionDetail(db, slug))),

    restoreSectionCourse: (input) =>
      dbCall(
        "restore_section_course",
        async () =>
          await runWithClient(
            db,
            async (tx) => await restoreSectionCourseInTransaction(tx, input)
          )
      ).pipe(Effect.flatMap((slug) => loadSectionCourseDetail(db, slug))),

    restoreTerm: (input) =>
      dbCall(
        "restore_term",
        async () =>
          await runWithClient(
            db,
            async (tx) => await restoreTermInTransaction(tx, input)
          )
      ).pipe(Effect.flatMap((slug) => loadTermDetail(db, slug))),

    setProgramHoursTarget: (input) =>
      dbCall(
        "set_program_hours_target",
        async () =>
          await runWithClient(db, async (tx) => {
            const programRow = await tx.program.findFirst({
              select: programSelect,
              where: { slug: input.id },
            });

            if (programRow === null) {
              throw academicsNotFoundError("program");
            }

            const program = decodeRow(programRecordSchema, programRow);

            const actorId = toBigIntId(input.actorId) ?? -1n;

            const assigned = await tx.adviserAssignment.findFirst({
              where: {
                adviserId: actorId,
                OR: [
                  { programId: program.id },
                  { section: { programId: program.id } },
                ],
                status: "active",
              },
            });

            if (assigned === null) {
              throw academicsForbiddenError("program_target_adviser_only");
            }

            const updatedRow = await tx.program.update({
              data: {
                requiredHoursDefault: Math.round(input.minutes / 60),
                updatedById: toBigIntId(input.actorId),
              },
              select: programSelect,
              where: { id: program.id },
            });

            const updated = decodeRow(programRecordSchema, updatedRow);

            await appendAuditRow(tx, {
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
            });

            return toProgramRow(updated);
          })
      ),

    setProgramOjtStart: (input) =>
      dbCall("set_program_ojt_start", async () => {
        const slug = await runWithClient(db, async (tx) => {
          const programRow = await tx.program.findFirst({
            where: { slug: input.id },
          });

          if (programRow === null) {
            throw academicsNotFoundError("program_unknown");
          }

          const program = decodeRow(programLookupSchema, programRow);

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

          const updated = decodeRow(slugRowSchema, updatedRow);

          await appendAuditRow(tx, {
            action: "program.ojt_start_changed",
            actorId: input.actorId,
            actorRole: input.actorRole,
            outcome: "done",
            targetId: updated.slug,
            targetType: "program",
          });

          return updated.slug;
        });

        return await readProgramRow(db, slug);
      }),

    setTermState: (input) =>
      dbCall(
        "set_term_state",
        async () =>
          await runWithClient(
            db,
            async (tx) => await setTermStateInTransaction(tx, input)
          )
      ).pipe(Effect.flatMap((slug) => loadTermDetail(db, slug))),

    updateCourseHours: (input) =>
      dbCall("update_course_hours", async () => {
        if (
          !Number.isInteger(input.hours) ||
          input.hours < 1 ||
          input.hours > 1000
        ) {
          throw academicsValidationError("course_hours_invalid");
        }

        const program = await runWithClient(db, async (tx) => {
          const found = await findProgramByCode(tx, input.id);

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

          const updated = decodeRow(programRecordSchema, updatedRow);

          await appendAuditRow(tx, {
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
          });

          return updated;
        });

        const live = await livePlacementCountFor(db, program.id);

        return toCourseRow(program, live);
      }),

    updateSection: (input) =>
      dbCall(
        "update_section",
        async () =>
          await runWithClient(
            db,
            async (tx) => await updateSectionInTransaction(tx, input)
          )
      ).pipe(Effect.flatMap((slug) => loadSectionDetail(db, slug))),

    updateTerm: (input) =>
      dbCall(
        "update_term",
        async () =>
          await runWithClient(
            db,
            async (tx) => await updateTermInTransaction(tx, input)
          )
      ).pipe(Effect.flatMap((slug) => loadTermDetail(db, slug))),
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
    assignSectionCourse: (input) =>
      runOnRepository((repo) => repo.assignSectionCourse(input)),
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
