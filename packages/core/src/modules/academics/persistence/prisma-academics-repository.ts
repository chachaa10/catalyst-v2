import { randomUUID } from "node:crypto";

import type { Database } from "@catalyst-v2/db";
import type { Prisma, Semester } from "@catalyst-v2/db/generated";
import type { AcademicsRepository } from "@core/modules/academics/application/ports/academics-repository";
import { PROGRAMS } from "@core/modules/academics/catalog";
import type { HolidayRow } from "@core/modules/academics/domain/academics";
import {
  normalizeSectionCode,
  sectionYearLevel,
} from "@core/modules/academics/domain/academics";
import { schoolDayKey } from "@core/modules/academics/domain/school-days";
import { appendAuditRow, toAuditRow } from "@core/modules/audit/audit.public";
import {
  AppError,
  conflictError,
  databaseError,
  forbiddenError,
  notFoundError,
  validationError,
} from "@core/shared/errors";
import { isNumericId, slugify, toBigIntId } from "@core/shared/keys";
import { Effect } from "effect";

type Contract = typeof AcademicsRepository.Service;

type Client = Database | Prisma.TransactionClient;

type Tx = Prisma.TransactionClient;

type ArchiveInput = Parameters<Contract["archiveTerm"]>[0];

type CreateSectionCourseInput = Parameters<Contract["createSectionCourse"]>[0];

type AssignSectionCourseInput = Parameters<Contract["assignSectionCourse"]>[0];

type ReassignAdviserInput = Parameters<Contract["reassignAdviser"]>[0];

const INSTITUTION_NAME = "La Concepcion College";
const COURSE_CODE = "OJT";
const COURSE_NAME = "On-the-Job Training";

const validationHints = [
  "outside the term",
  "must match",
  "whole hours",
  "Select 3rd year",
  "end date must",
  "holds no year level",
  "invalid",
];

const conflictHints = [
  "already",
  "Cannot",
  "Only one",
  "archived",
  "deactivated",
  "active placement",
  "student program",
  "student year level",
  "active term",
];

const asAppError = (
  cause: unknown,
  fallback: string,
  uniqueMessage = "A record with this code already exists."
) => {
  if (cause instanceof AppError) {
    return cause;
  }

  if (cause instanceof Error) {
    const { message } = cause;

    if (message.includes("Unique constraint")) {
      return conflictError(uniqueMessage);
    }

    if (message.includes("Unknown") || message.includes("not found")) {
      return notFoundError(message);
    }

    if (validationHints.some((hint) => message.includes(hint))) {
      return validationError(message);
    }

    if (conflictHints.some((hint) => message.includes(hint))) {
      return conflictError(message);
    }
  }

  return databaseError(fallback);
};

const dbCall = <A>(
  fallback: string,
  run: () => Promise<A>,
  uniqueMessage?: string
) =>
  Effect.tryPromise({
    catch: (cause: unknown) =>
      uniqueMessage === undefined
        ? asAppError(cause, fallback)
        : asAppError(cause, fallback, uniqueMessage),
    try: run,
  });

const actorBigInt = (actorId: string) => {
  const value = toBigIntId(actorId);

  if (value === null) {
    throw validationError("The actor account is invalid.");
  }

  return value;
};

const capitalize = (text: string) =>
  text.length === 0 ? text : `${text[0]?.toUpperCase()}${text.slice(1)}`;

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

  if (lower.includes("summer")) {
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

  const parts: { academicYear: string; semester: Semester } = {
    academicYear: academicYearFromText(text),
    semester: semesterFromText(text),
  };

  return parts;
};

const termNameFor = (academicYear: string, semester: string) =>
  `${academicYear} ${capitalize(semester)}`;

const allowedTransitionsFor = (state: string) => {
  if (state === "active") {
    return ["closed"];
  }

  if (state === "planned") {
    return ["active", "closed"];
  }

  return [];
};

const toCalendarDate = (date: Date) =>
  new Date(`${schoolDayKey(date)}T00:00:00.000Z`);

const ensureInstitution = async (client: Client) => {
  const bySlug = await client.institution.findFirst({
    where: { slug: "main" },
  });

  if (bySlug) {
    return bySlug;
  }

  const existing = await client.institution.findFirst({
    orderBy: { id: "asc" },
  });

  if (existing) {
    return existing;
  }

  const created = await client.institution.create({
    data: { name: INSTITUTION_NAME, slug: "main" },
  });

  return created;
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

  return program;
};

const findTermByCode = async (client: Client, termCode: string) => {
  const code = termCode.trim();

  const bySlug = await client.academicTerm.findFirst({
    where: { archivedAt: null, slug: code },
  });

  if (bySlug) {
    return bySlug;
  }

  const byYear = await client.academicTerm.findFirst({
    where: { academicYear: code, archivedAt: null },
  });

  return byYear;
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

  return user;
};

const requireAdviser = async (client: Client, adviserId: string) => {
  const user = await findUserByIdOrSlug(client, adviserId);

  if (!user) {
    throw notFoundError("Unknown adviser.");
  }

  if (user.archivedAt !== null || user.status !== "active") {
    throw conflictError(
      "Choose an active adviser. The account is deactivated or archived."
    );
  }

  if (user.role !== "adviser") {
    throw conflictError("Choose an active adviser account.");
  }

  return user;
};

const termSelect = {
  _count: { select: { enrollments: true, sections: true } },
  academicYear: true,
  archivedAt: true,
  createdAt: true,
  endDate: true,
  id: true,
  institutionId: true,
  semester: true,
  slug: true,
  startDate: true,
  status: true,
  updatedAt: true,
} as const;

type TermRecord = Prisma.AcademicTermGetPayload<{
  select: typeof termSelect;
}>;

const toTermRow = (record: TermRecord) => ({
  archivedAt: record.archivedAt,
  code: record.slug,
  courseCount: 0,
  endsAt: record.endDate,
  id: record.slug,
  name: termNameFor(record.academicYear, record.semester),
  sectionCount: record._count.sections,
  startsAt: record.startDate,
  state: termStateToDomain(record.status),
  studentCount: record._count.enrollments,
});

const toTermDetail = (record: TermRecord) => ({
  ...toTermRow(record),
  createdAt: record.createdAt,
  updatedAt: record.updatedAt,
});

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

const toProgramRow = (record: ProgramRecord) => ({
  code: record.slug,
  id: record.slug,
  name: record.name,
  ojtStartYear: record.ojtStartYear,
  ojtTargetMinutes: record.requiredHoursDefault * 60,
  sectionCount: record._count.sections,
  studentCount: record._count.enrollments,
});

const toCourseRow = (
  program: { name: string; requiredHoursDefault: number; slug: string },
  livePlacementCount: number
) => ({
  code: COURSE_CODE,
  defaultHours: program.requiredHoursDefault,
  id: program.slug,
  livePlacementCount,
  name: COURSE_NAME,
  programCode: program.slug,
  programName: program.name,
});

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

const toSectionRow = (record: SectionRecord) => ({
  archivedAt: record.archivedAt,
  code: record.generatedName,
  courseCount: record._count.adviserAssignments,
  id: record.slug,
  programCode: record.program.slug,
  programName: record.program.name,
  studentCount: record._count.enrollments,
  termCode: record.term.slug,
  termId: record.term.slug,
});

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

const coursePartsFor = (record: AssignmentRecord, studentCount: number) => ({
  adviserId: record.adviserId,
  adviserName: record.adviser.name,
  archivedAt: record.status === "revoked" ? record.revokedAt : null,
  programCode: record.section?.program.slug ?? "",
  sectionCode: record.section?.generatedName ?? "",
  sectionId: record.section?.slug ?? "",
  slug: record.slug,
  studentCount,
  termCode: record.section?.term.slug ?? record.term.slug,
});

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

  return rows.map((row) => ({
    name: row.student.name,
    studentId: row.student.studentProfile?.studentId ?? "",
  }));
};

const readTermDetail = async (db: Database, slug: string) => {
  const row = await db.academicTerm.findFirst({
    select: termSelect,
    where: { slug },
  });

  return row === null ? null : toTermDetail(row);
};

const loadTermDetail = (db: Database, slug: string) =>
  dbCall("Could not read the term.", async () => {
    const row = await readTermDetail(db, slug);

    if (row === null) {
      throw notFoundError("Term not found.");
    }

    return row;
  });

const readSectionDetail = async (db: Database, slug: string) => {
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

const loadSectionDetail = (db: Database, slug: string) =>
  dbCall("Could not read the section.", async () => {
    const row = await readSectionDetail(db, slug);

    if (row === null) {
      throw notFoundError("Section not found.");
    }

    return row;
  });

const readSectionCourseDetail = async (db: Database, slug: string) => {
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

const loadSectionCourseDetail = (db: Database, slug: string) =>
  dbCall("Could not read the section course.", async () => {
    const row = await readSectionCourseDetail(db, slug);

    if (row === null) {
      throw notFoundError("Section course not found.");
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
    throw conflictError("A term with this code already exists.");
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
      throw conflictError("Only one active term is allowed.");
    }
  }

  const term = await tx.academicTerm.create({
    data: {
      academicYear: parts.academicYear,
      createdById: toBigIntId(input.actorId),
      endDate: input.endsAt,
      institutionId: institution.id,
      semester: parts.semester,
      slug,
      startDate: input.startsAt,
      status,
      updatedById: toBigIntId(input.actorId),
    },
  });

  await appendAuditRow(tx, {
    action: "term.create",
    actorId: input.actorId,
    actorRole: input.actorRole,
    outcome: "done",
    targetId: term.slug,
    targetType: "academic_term",
  });

  return term.slug;
};

const findTermBySlugTx = async (tx: Tx, slug: string) => {
  const term = await tx.academicTerm.findFirst({ where: { slug } });

  if (term === null) {
    throw notFoundError("Unknown term.");
  }

  return term;
};

const setTermStateInTransaction = async (
  tx: Tx,
  input: Parameters<Contract["setTermState"]>[0]
) => {
  const term = await findTermBySlugTx(tx, input.id);

  if (term.archivedAt !== null) {
    throw conflictError("This term is archived. Restore it first.");
  }

  const current = termStateToDomain(term.status);
  const allowed = allowedTransitionsFor(current);

  if (!allowed.includes(input.state)) {
    throw conflictError(
      `Cannot move a term from ${current} to ${input.state}.`
    );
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
      throw conflictError(
        "Only one active term is allowed. Close the active term first."
      );
    }
  }

  const updated = await tx.academicTerm.update({
    data: {
      status: termStatusToDb(input.state),
      updatedById: toBigIntId(input.actorId),
    },
    where: { id: term.id },
  });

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
    throw conflictError("This term is archived. Restore it first.");
  }

  if (input.endsAt <= input.startsAt) {
    throw validationError("The end date must be after the start date.");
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
    throw conflictError("A term with this code already exists.");
  }

  const updated = await tx.academicTerm.update({
    data: {
      academicYear: parts.academicYear,
      endDate: input.endsAt,
      semester: parts.semester,
      slug,
      startDate: input.startsAt,
      updatedById: toBigIntId(input.actorId),
    },
    where: { id: term.id },
  });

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
    throw conflictError("This term is already archived.");
  }

  if (term.status === "active") {
    throw conflictError("Cannot archive the active term. Close it first.");
  }

  const sections = await tx.section.count({
    where: { archivedAt: null, termId: term.id },
  });

  if (sections > 0) {
    throw conflictError("Cannot archive a term that still has sections.");
  }

  const updated = await tx.academicTerm.update({
    data: {
      archivedAt: new Date(),
      archivedById: toBigIntId(input.actorId),
      archiveReason: input.reason.length > 0 ? input.reason : null,
      updatedById: toBigIntId(input.actorId),
    },
    where: { id: term.id },
  });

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
    throw conflictError("This term is not archived.");
  }

  const updated = await tx.academicTerm.update({
    data: {
      archivedAt: null,
      archivedById: null,
      archiveReason: null,
      updatedById: toBigIntId(input.actorId),
    },
    where: { id: term.id },
  });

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
    throw notFoundError("Unknown program.");
  }

  const term = await findTermByCode(tx, input.termCode);

  if (term === null) {
    throw notFoundError("Unknown term.");
  }

  const parsed = parseSectionCode(input.code);

  if (parsed.yearLevel === null || parsed.identifier.length === 0) {
    throw validationError("The section code holds no year level.");
  }

  if (parsed.yearLevel !== program.ojtStartYear) {
    throw validationError("The section year must match the program OJT year.");
  }

  const section = await tx.section.create({
    data: {
      createdById: toBigIntId(input.actorId),
      generatedName: parsed.normalized,
      programId: program.id,
      sectionIdentifier: parsed.identifier,
      slug: sectionSlugFor(parsed.normalized),
      termId: term.id,
      updatedById: toBigIntId(input.actorId),
      yearLevel: parsed.yearLevel,
    },
  });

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
    throw notFoundError("Unknown section.");
  }

  return section;
};

const updateSectionInTransaction = async (
  tx: Tx,
  input: Parameters<Contract["updateSection"]>[0]
) => {
  const section = await findSectionBySlugTx(tx, input.id);

  if (section.archivedAt !== null) {
    throw conflictError("This section is archived. Restore it first.");
  }

  const parsed = parseSectionCode(input.code);

  if (parsed.yearLevel === null || parsed.identifier.length === 0) {
    throw validationError("The section code holds no year level.");
  }

  if (parsed.yearLevel !== section.program.ojtStartYear) {
    throw validationError("The section year must match the program OJT year.");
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
    throw conflictError("A section with this code already exists.");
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
    throw conflictError("This section is already archived.");
  }

  const assignments = await tx.adviserAssignment.count({
    where: { sectionId: section.id, status: "active" },
  });

  if (assignments > 0) {
    throw conflictError(
      "Cannot archive a section that still has section courses."
    );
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
    throw conflictError("This section is not archived.");
  }

  if (section.term.archivedAt !== null) {
    throw conflictError("Restore the term before the section.");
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
    throw notFoundError("Unknown section course.");
  }

  return row;
};

const createSectionCourseInTransaction = async (
  tx: Tx,
  input: CreateSectionCourseInput
) => {
  const section = await tx.section.findFirst({
    where: { slug: input.sectionId },
  });

  if (section === null) {
    throw notFoundError("Unknown section.");
  }

  if (section.archivedAt !== null) {
    throw conflictError("This section is archived. Restore it first.");
  }

  if (input.courseCode.trim().toUpperCase() !== COURSE_CODE) {
    throw notFoundError("Unknown practicum course.");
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
    return existing.slug;
  }

  const created = await tx.adviserAssignment.create({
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
    throw conflictError("This section course is archived. Restore it first.");
  }

  if (existing.sectionId === null) {
    throw notFoundError("Unknown section course.");
  }

  const adviser = await requireAdviser(tx, input.adviserId);

  if (adviser.id === existing.adviserId) {
    return existing.slug;
  }

  await tx.adviserAssignment.update({
    data: { status: "superseded" },
    where: { id: existing.id },
  });

  const created = await tx.adviserAssignment.create({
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
    throw conflictError("This section course is already archived.");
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
      throw conflictError(
        "Cannot archive a section course with active enrollments or placements."
      );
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
    throw conflictError("This section course is not archived.");
  }

  if (existing.section?.archivedAt !== null && existing.section !== null) {
    throw conflictError("Restore the section before the course.");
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
    throw conflictError("This section course is archived.");
  }

  if (assignment.section === null || assignment.sectionId === null) {
    throw notFoundError("Unknown section course.");
  }

  if (assignment.section.archivedAt !== null) {
    throw conflictError("This section is archived.");
  }

  if (assignment.section.term.archivedAt !== null) {
    throw conflictError("This term is archived.");
  }

  if (assignment.section.term.status !== "active") {
    throw conflictError("Choose a section course in the active term.");
  }

  return assignment.section;
};

const requireStudent = async (tx: Tx, profileId: string) => {
  const student = await findUserByIdOrSlug(tx, profileId);

  if (student === null) {
    throw notFoundError("Unknown student.");
  }

  return student;
};

type StudentRecord = Awaited<ReturnType<typeof requireStudent>>;

type EnrollmentRecord = Awaited<ReturnType<Tx["enrollment"]["findUnique"]>>;

const checkExistingEnrollment = (
  existing: EnrollmentRecord,
  section: TxSection
) => {
  if (existing === null) {
    return;
  }

  if (existing.programId !== section.programId) {
    throw conflictError("Choose a section course in the student program.");
  }

  if (existing.yearLevel !== section.yearLevel) {
    throw conflictError("Choose a section course for the student year level.");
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
    throw conflictError(
      "End the active placement before you change the section."
    );
  }
};

const assignSectionCourseInTransaction = async (
  tx: Tx,
  input: AssignSectionCourseInput
) => {
  const assignment = await findAssignmentBySlugTx(tx, input.sectionCourseId);
  const section = assignableSectionFor(assignment);
  const student = await requireStudent(tx, input.profileId);

  const existing = await tx.enrollment.findUnique({
    where: {
      studentId_termId: {
        studentId: student.id,
        termId: assignment.termId,
      },
    },
  });

  checkExistingEnrollment(existing, section);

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

  const enrollment = await tx.enrollment.upsert({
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

const readProgramRow = async (db: Database, slug: string) => {
  const program = await db.program.findFirst({
    select: programSelect,
    where: { slug },
  });

  if (program === null) {
    throw notFoundError("Program not found.");
  }

  return toProgramRow(program);
};

const livePlacementCountFor = async (db: Database, programId: bigint) =>
  await db.placement.count({
    where: { programId, status: "active" },
  });

const holidayIdFor = (date: Date, name: string) =>
  `holiday-${schoolDayKey(date)}-${slugify(name, 24)}`;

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

const enrollmentCountsFor = async (db: Database, sectionIds: bigint[]) => {
  if (sectionIds.length === 0) {
    return new Map<bigint | null, number>();
  }

  const grouped = await db.enrollment.groupBy({
    by: ["sectionId"],
    _count: { _all: true },
    where: { sectionId: { in: sectionIds }, status: "enrolled" },
  });

  return new Map(grouped.map((row) => [row.sectionId, row._count._all]));
};

const readSectionCourseList = async (db: Database, rawSearch: string) => {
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
    matching.map((row) => row.id)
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

export const createPrismaAcademicsRepository = (db: Database) =>
  ({
    addHoliday: (input) =>
      dbCall(
        "Could not add the holiday.",
        async () =>
          await db.$transaction(async (tx) => {
            const term = await tx.academicTerm.findFirst({
              where: { slug: input.termId },
            });

            if (term === null || term.archivedAt !== null) {
              throw notFoundError("Unknown term.");
            }

            const date = toCalendarDate(input.date);

            if (
              date < toCalendarDate(term.startDate) ||
              date > toCalendarDate(term.endDate)
            ) {
              throw validationError("The date is outside the term.");
            }

            const name = input.name.trim();

            const holiday: HolidayRow = {
              date,
              id: holidayIdFor(date, name),
              name,
              termCode: term.slug,
              termId: term.slug,
            };

            await appendAuditRow(tx, {
              action: "holiday.add",
              actorId: input.actorId,
              actorRole: input.actorRole,
              metadata: { date: schoolDayKey(date), name },
              outcome: "done",
              targetId: term.slug,
              targetType: "academic_term",
            });

            return { changed: true, holiday };
          })
      ),

    archiveSection: (input) =>
      dbCall(
        "Could not archive the section.",
        async () =>
          await db.$transaction(
            async (tx) => await archiveSectionInTransaction(tx, input)
          )
      ).pipe(Effect.flatMap((slug) => loadSectionDetail(db, slug))),

    archiveSectionCourse: (input) =>
      dbCall(
        "Could not archive the section course.",
        async () =>
          await db.$transaction(
            async (tx) => await archiveSectionCourseInTransaction(tx, input)
          )
      ).pipe(Effect.flatMap((slug) => loadSectionCourseDetail(db, slug))),

    archiveTerm: (input) =>
      dbCall(
        "Could not archive the term.",
        async () =>
          await db.$transaction(
            async (tx) => await archiveTermInTransaction(tx, input)
          )
      ).pipe(Effect.flatMap((slug) => loadTermDetail(db, slug))),

    assignSectionCourse: (input) =>
      dbCall(
        "Could not assign the section course.",
        async () =>
          await db.$transaction(
            async (tx) => await assignSectionCourseInTransaction(tx, input)
          )
      ),

    auditFor: (targetType, targetId) =>
      dbCall("Could not read the audit trail.", async () => {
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

        return rows.map((row) => {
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
        "Could not create the section.",
        async () =>
          await db.$transaction(
            async (tx) => await createSectionInTransaction(tx, input)
          ),
        "A section with this code already exists."
      ).pipe(Effect.flatMap((slug) => loadSectionDetail(db, slug))),

    createSectionCourse: (input) =>
      dbCall(
        "Could not add the section course.",
        async () =>
          await db.$transaction(
            async (tx) => await createSectionCourseInTransaction(tx, input)
          )
      ).pipe(Effect.flatMap((slug) => loadSectionCourseDetail(db, slug))),

    createTerm: (input) =>
      dbCall(
        "Could not create the term.",
        async () =>
          await db.$transaction(
            async (tx) => await createTermInTransaction(tx, input)
          ),
        "A term with this code already exists."
      ).pipe(Effect.flatMap((slug) => loadTermDetail(db, slug))),

    findActiveTerm: dbCall("Could not read the active term.", async () => {
      const row = await db.academicTerm.findFirst({
        orderBy: { startDate: "desc" },
        select: termSelect,
        where: { archivedAt: null, status: "active" },
      });

      return row === null ? null : toTermDetail(row);
    }),

    getSection: (id) =>
      dbCall(
        "Could not read the section.",
        async () => await readSectionDetail(db, id)
      ),

    getSectionCourse: (id) =>
      dbCall(
        "Could not read the section course.",
        async () => await readSectionCourseDetail(db, id)
      ),

    getTerm: (id) =>
      dbCall(
        "Could not read the term.",
        async () => await readTermDetail(db, id)
      ),

    listAdvisers: dbCall("Could not read advisers.", async () => {
      const rows = await db.user.findMany({
        orderBy: { name: "asc" },
        select: { email: true, id: true, name: true },
        where: { archivedAt: null, role: "adviser", status: "active" },
      });

      return rows.map((row) => ({
        email: row.email,
        id: String(row.id),
        name: row.name,
      }));
    }),

    listCourses: dbCall("Could not list the courses.", async () => {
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

    listHolidays: () => Effect.succeed<HolidayRow[]>([]),

    listPrograms: dbCall("Could not list the programs.", async () => {
      const rows = await db.program.findMany({
        orderBy: { slug: "asc" },
        select: programSelect,
        where: inactiveProgramWhere,
      });

      return rows.map(toProgramRow);
    }),

    listSectionCourses: (filter) =>
      dbCall(
        "Could not list the section courses.",
        async () => await readSectionCourseList(db, filter.search)
      ),

    listSections: (filter) =>
      dbCall("Could not list the sections.", async () => {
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

    listTerms: (filter) =>
      dbCall("Could not list the terms.", async () => {
        const search = filter.search.trim();

        const where: Prisma.AcademicTermWhereInput = {
          archivedAt: archivedWhere(filter.archive),
        };

        if (search.length > 0) {
          where.OR = [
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

    readSchoolCalendar: dbCall(
      "Could not read the school calendar.",
      async () => {
        const terms = await db.academicTerm.findMany({
          select: { endDate: true, startDate: true },
          where: { archivedAt: null },
        });

        const holidays: Date[] = [];

        return {
          holidays,
          terms: terms.map((term) => ({
            endsAt: term.endDate,
            startsAt: term.startDate,
          })),
        };
      }
    ),

    reassignAdviser: (input) =>
      dbCall(
        "Could not reassign the adviser.",
        async () =>
          await db.$transaction(
            async (tx) => await reassignAdviserInTransaction(tx, input)
          )
      ).pipe(Effect.flatMap((slug) => loadSectionCourseDetail(db, slug))),

    removeHoliday: (input) =>
      dbCall("Could not remove the holiday.", async () => {
        if (!input.id.startsWith("holiday-")) {
          throw notFoundError("Unknown holiday.");
        }

        const datePart = input.id.slice(
          "holiday-".length,
          "holiday-".length + 10
        );

        const namePart = input.id.slice("holiday-".length + 11);

        const holiday: HolidayRow = {
          date: new Date(`${datePart}T00:00:00.000Z`),
          id: input.id,
          name: namePart,
          termCode: "",
          termId: "",
        };

        await appendAuditRow(db, {
          action: "holiday.remove",
          actorId: input.actorId,
          actorRole: input.actorRole,
          metadata: { date: datePart, name: namePart },
          outcome: "done",
          targetType: "academic_term",
        });

        return holiday;
      }),

    restoreSection: (input) =>
      dbCall(
        "Could not restore the section.",
        async () =>
          await db.$transaction(
            async (tx) => await restoreSectionInTransaction(tx, input)
          )
      ).pipe(Effect.flatMap((slug) => loadSectionDetail(db, slug))),

    restoreSectionCourse: (input) =>
      dbCall(
        "Could not restore the section course.",
        async () =>
          await db.$transaction(
            async (tx) => await restoreSectionCourseInTransaction(tx, input)
          )
      ).pipe(Effect.flatMap((slug) => loadSectionCourseDetail(db, slug))),

    restoreTerm: (input) =>
      dbCall(
        "Could not restore the term.",
        async () =>
          await db.$transaction(
            async (tx) => await restoreTermInTransaction(tx, input)
          )
      ).pipe(Effect.flatMap((slug) => loadTermDetail(db, slug))),

    setProgramHoursTarget: (input) =>
      dbCall(
        "Could not change the program hours target.",
        async () =>
          await db.$transaction(async (tx) => {
            const program = await tx.program.findFirst({
              select: programSelect,
              where: { slug: input.id },
            });

            if (program === null) {
              throw notFoundError("Program not found.");
            }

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
              throw forbiddenError(
                "Only an adviser assigned to the program sets its target."
              );
            }

            const updated = await tx.program.update({
              data: {
                requiredHoursDefault: Math.round(input.minutes / 60),
                updatedById: toBigIntId(input.actorId),
              },
              select: programSelect,
              where: { id: program.id },
            });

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
      dbCall("Could not change the OJT start year.", async () => {
        const slug = await db.$transaction(async (tx) => {
          const program = await tx.program.findFirst({
            where: { slug: input.id },
          });

          if (program === null) {
            throw notFoundError("Unknown program.");
          }

          if (input.ojtStartYear !== 3 && input.ojtStartYear !== 4) {
            throw validationError("Select 3rd year or 4th year.");
          }

          const updated = await tx.program.update({
            data: {
              ojtStartYear: input.ojtStartYear,
              updatedById: toBigIntId(input.actorId),
            },
            where: { id: program.id },
          });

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

        const programRow = await readProgramRow(db, slug);

        return programRow;
      }),

    setTermState: (input) =>
      dbCall(
        "Could not change the term state.",
        async () =>
          await db.$transaction(
            async (tx) => await setTermStateInTransaction(tx, input)
          )
      ).pipe(Effect.flatMap((slug) => loadTermDetail(db, slug))),

    updateCourseHours: (input) =>
      dbCall("Could not save the OJT hours.", async () => {
        if (
          !Number.isInteger(input.hours) ||
          input.hours < 1 ||
          input.hours > 1000
        ) {
          throw validationError("Enter 1 to 1000 whole hours.");
        }

        const program = await db.$transaction(async (tx) => {
          const found = await findProgramByCode(tx, input.id);

          if (found === null) {
            throw notFoundError("Unknown course.");
          }

          const updated = await tx.program.update({
            data: {
              requiredHoursDefault: input.hours,
              updatedById: toBigIntId(input.actorId),
            },
            select: programSelect,
            where: { id: found.id },
          });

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
        "Could not update the section.",
        async () =>
          await db.$transaction(
            async (tx) => await updateSectionInTransaction(tx, input)
          )
      ).pipe(Effect.flatMap((slug) => loadSectionDetail(db, slug))),

    updateTerm: (input) =>
      dbCall(
        "Could not update the term.",
        async () =>
          await db.$transaction(
            async (tx) => await updateTermInTransaction(tx, input)
          )
      ).pipe(Effect.flatMap((slug) => loadTermDetail(db, slug))),
  }) satisfies Contract;
