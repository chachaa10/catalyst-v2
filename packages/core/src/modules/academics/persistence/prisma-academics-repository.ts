import { randomUUID } from "node:crypto";

import type {
  Database,
  CollectionRowOf,
  Condition,
  ModelAccessor,
} from "@catalyst-v2/db";
import { and, or, not } from "@catalyst-v2/db";
import {
  AdviserAssignmentStatus,
  EnrollmentStatus,
  PlacementStatus,
} from "@catalyst-v2/db/enums";
import type { Semester } from "@catalyst-v2/db/enums";
import type { Contract } from "@catalyst-v2/db/generated8";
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
import { pageResultOf, pageWindowOf } from "@core/shared/page";
import type { PageInput, PageResult } from "@core/shared/page";
import type { RowDecodeError } from "@core/shared/persistence-row";
import {
  decodeRowEffect,
  decodeRowResult,
  liftRowResult,
} from "@core/shared/persistence-row";
import { withActiveDatabase } from "@core/shared/transaction";
import type { DatabaseClient } from "@core/shared/transaction";
import type { Schema } from "effect";
import { Effect, Predicate, Result } from "effect";

import {
  adviserOptionRowSchema,
  assignmentRecordSchema,
  auditRowSchema,
  calendarTermRowSchema,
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

type Service = typeof AcademicsRepository.Service;

type TermAccessor = ModelAccessor<Contract, "AcademicTerm", "public">;

type SectionAccessor = ModelAccessor<Contract, "Section", "public">;

type ProgramAccessor = ModelAccessor<Contract, "Program", "public">;

type PlacementAccessor = ModelAccessor<Contract, "Placement", "public">;

type EnrollmentAccessor = ModelAccessor<Contract, "Enrollment", "public">;

type AssignmentAccessor = ModelAccessor<
  Contract,
  "AdviserAssignment",
  "public"
>;

type PlacementCondition = (x: PlacementAccessor) => Condition<Contract>;

type Client = DatabaseClient;

type Tx = DatabaseClient;

type ArchiveInput = Parameters<Service["archiveTerm"]>[0];

type CreateSectionCourseInput = Parameters<Service["createSectionCourse"]>[0];

type AssignSectionCourseInput = Parameters<Service["assignSectionCourse"]>[0];

type ReassignAdviserInput = Parameters<Service["reassignAdviser"]>[0];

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

const hasUniqueViolation = (cause: unknown) => {
  let current: unknown = cause;

  while (Predicate.isObject(current)) {
    if ("sqlState" in current && current["sqlState"] === "23505") {
      return true;
    }

    if (!("cause" in current)) {
      break;
    }

    current = current["cause"];
  }

  return false;
};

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

  if (hasUniqueViolation(cause)) {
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

const dateKey = (value: Date | string) =>
  Predicate.isString(value)
    ? value.slice(0, 10)
    : value.toISOString().slice(0, 10);

const isoDate = (value: Date | string) =>
  Predicate.isString(value) ? value : value.toISOString().slice(0, 10);

const overlappingTermExists = async (
  client: Client,
  institutionId: bigint,
  startsAt: Date,
  endsAt: Date,
  excludeId?: bigint
) => {
  const terms = await client.orm.public.AcademicTerm.where((x) =>
    and(
      x.institutionId.eq(institutionId),
      ...(excludeId === undefined ? [] : [not(x.id.eq(excludeId))])
    )
  )
    .select("endDate", "id", "startDate")
    .all();

  return Result.map(
    Result.all(
      terms.map((term) =>
        decodeRowResult(termOverlapSchema, {
          endDate: new Date(term.endDate),
          startDate: new Date(term.startDate),
        })
      )
    ),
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
  const bySlug = await client.orm.public.Institution.where((x) =>
    x.slug.eq("main")
  ).first();

  if (bySlug) {
    return decodeRowResult(institutionRowSchema, bySlug);
  }

  const existing = await client.orm.public.Institution.orderBy([
    (x) => x.id.asc(),
  ]).first();

  if (existing) {
    return decodeRowResult(institutionRowSchema, existing);
  }

  const created = await client.orm.public.Institution.create({
    name: INSTITUTION_NAME,
    slug: "main",
  });

  return decodeRowResult(institutionRowSchema, created);
};

const ensurePrograms = async (client: Client, institutionId: bigint) => {
  await Promise.all(
    PROGRAMS.map(
      async (program) =>
        await client.orm.public.Program.upsert({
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
          conflictOn: ["slug"],
        })
    )
  );
};

const findProgramByCode = async (client: Client, programCode: string) => {
  const code = programCode.trim();

  const program = await client.orm.public.Program.where((x) =>
    and(
      x.archivedAt.eq(null),
      or(x.slug.eq(code.toLowerCase()), x.abbreviation.eq(code))
    )
  ).first();

  return program === null
    ? Result.succeed(null)
    : decodeRowResult(programLookupSchema, program);
};

const findTermByCode = async (client: Client, termCode: string) => {
  const code = termCode.trim();

  const bySlug = await client.orm.public.AcademicTerm.where((x) =>
    and(x.archivedAt.eq(null), x.slug.eq(code))
  ).first();

  if (bySlug) {
    return decodeRowResult(termLookupSchema, bySlug);
  }

  const byYear = await client.orm.public.AcademicTerm.where((x) =>
    and(x.academicYear.eq(code), x.archivedAt.eq(null))
  ).first();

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
      ? client.orm.public.User.where((x) => x.slug.eq(trimmed)).first()
      : client.orm.public.User.where((x) => x.id.eq(numeric)).first();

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

const requireRelation = <T>(
  value: T | null,
  reason: AcademicsDatabaseReason
) => {
  if (value === null) {
    throw academicsDatabaseError(reason);
  }

  return value;
};

const termSelect = (q: Database["orm"]["public"]["AcademicTerm"]) =>
  q
    .select(
      "academicYear",
      "archivedAt",
      "code",
      "createdAt",
      "endDate",
      "id",
      "institutionId",
      "name",
      "semester",
      "slug",
      "startDate",
      "status",
      "updatedAt"
    )
    .include("adviserAssignments", (r) =>
      r
        .where((assignment) =>
          and(assignment.status.eq("active"), assignment.revokedAt.eq(null))
        )
        .count()
    )
    .include("enrollments", (r) => r.count())
    .include("sections", (r) => r.count());

type TermRecord = CollectionRowOf<ReturnType<typeof termSelect>>;

const termRecordFor = (row: TermRecord) => ({
  ...row,
  _count: {
    courses: row.adviserAssignments,
    enrollments: row.enrollments,
    sections: row.sections,
  },
  endDate: new Date(row.endDate),
  startDate: new Date(row.startDate),
});

const toTermRow = (recordInput: TermRecord) =>
  Result.map(
    decodeRowResult(termRecordSchema, termRecordFor(recordInput)),
    (record) => ({
      archivedAt: record.archivedAt,
      code: record.code,
      courseCount: record._count.courses,
      endsAt: record.endDate,
      id: record.slug,
      name: record.name,
      sectionCount: record._count.sections,
      semester: record.semester,
      startsAt: record.startDate,
      state: termStateToDomain(record.status),
      studentCount: record._count.enrollments,
    })
  );

const toTermDetail = (recordInput: TermRecord) =>
  Result.map(
    Result.all({
      record: decodeRowResult(termRecordSchema, termRecordFor(recordInput)),
      row: toTermRow(recordInput),
    }),
    ({ record, row }) => ({
      ...row,
      createdAt: record.createdAt,
      updatedAt: record.updatedAt,
    })
  );

const programSelect = (q: Database["orm"]["public"]["Program"]) =>
  q
    .select(
      "abbreviation",
      "archivedAt",
      "id",
      "name",
      "ojtStartYear",
      "requiredHoursDefault",
      "slug",
      "status"
    )
    .include("enrollments", (r) => r.count())
    .include("sections", (r) => r.count());

type ProgramRecord = CollectionRowOf<ReturnType<typeof programSelect>>;

const programRecordFor = (row: ProgramRecord) => ({
  ...row,
  _count: { enrollments: row.enrollments, sections: row.sections },
});

const toProgramRow = (recordInput: ProgramRecord) =>
  Result.map(
    decodeRowResult(programRecordSchema, programRecordFor(recordInput)),
    (record) => ({
      abbreviation: record.abbreviation,
      code: record.slug,
      id: record.slug,
      name: record.name,
      ojtStartYear: record.ojtStartYear,
      ojtTargetMinutes: record.requiredHoursDefault * 60,
      sectionCount: record._count.sections,
      studentCount: record._count.enrollments,
    })
  );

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

const sectionSelect = (q: Database["orm"]["public"]["Section"]) =>
  q
    .select(
      "archivedAt",
      "generatedName",
      "id",
      "sectionIdentifier",
      "slug",
      "yearLevel"
    )
    .include("adviserAssignments", (r) =>
      r.where((x) => x.status.eq(AdviserAssignmentStatus.active)).count()
    )
    .include("enrollments", (r) =>
      r.where((x) => x.status.eq(EnrollmentStatus.enrolled)).count()
    )
    .include("program", (r) =>
      r.select("abbreviation", "id", "name", "ojtStartYear", "slug")
    )
    .include("term", (r) =>
      r.select("academicYear", "archivedAt", "id", "semester", "slug", "status")
    );

type SectionRecord = CollectionRowOf<ReturnType<typeof sectionSelect>>;

const sectionRecordFor = (
  row: SectionRecord,
  reason: AcademicsDatabaseReason
) => ({
  ...row,
  _count: {
    adviserAssignments: row.adviserAssignments,
    enrollments: row.enrollments,
  },
  program: requireRelation(row.program, reason),
  term: requireRelation(row.term, reason),
});

const toSectionRow = (recordInput: SectionRecord) =>
  Result.map(
    decodeRowResult(
      sectionRecordSchema,
      sectionRecordFor(recordInput, "read_section")
    ),
    (record) => ({
      archivedAt: record.archivedAt,
      code: record.generatedName,
      courseCount: record._count.adviserAssignments,
      id: record.slug,
      programCode: record.program.slug,
      programName: record.program.name,
      studentCount: record._count.enrollments,
      termCode: record.term.slug,
      termId: record.term.slug,
    })
  );

const assignmentSelect = (q: Database["orm"]["public"]["AdviserAssignment"]) =>
  q
    .select(
      "adviserId",
      "programId",
      "revokedAt",
      "sectionId",
      "slug",
      "status",
      "termId",
      "yearLevel"
    )
    .include("adviser", (r) => r.select("id", "name"))
    .include("program", (r) => r.select("name", "slug"))
    .include("section", (r) =>
      r
        .select("archivedAt", "generatedName", "id", "slug")
        .include("program", (p) => p.select("slug"))
        .include("term", (t) => t.select("slug"))
    )
    .include("term", (r) => r.select("slug"));

type AssignmentRecord = CollectionRowOf<ReturnType<typeof assignmentSelect>>;

const assignmentRecordFor = (
  row: AssignmentRecord,
  reason: AcademicsDatabaseReason
) => ({
  ...row,
  adviser: requireRelation(row.adviser, reason),
  section:
    row.section === null
      ? null
      : {
          ...row.section,
          program: requireRelation(row.section.program, reason),
          term: requireRelation(row.section.term, reason),
        },
  term: requireRelation(row.term, reason),
});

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
  studentCount: number,
  reason: AcademicsDatabaseReason = "read_section_course"
) =>
  Result.map(
    decodeRowResult(
      assignmentRecordSchema,
      assignmentRecordFor(recordInput, reason)
    ),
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
  const rows = await client.orm.public.Enrollment.where((x) =>
    and(x.sectionId.eq(sectionId), x.status.eq("enrolled"))
  )
    .include("student", (student) =>
      student
        .select("name")
        .include("studentProfile", (profile) => profile.select("studentId"))
    )
    .orderBy([(x) => x.enrolledAt.asc()])
    .all();

  return Result.map(
    Result.all(
      rows.map((rowInput) =>
        decodeRowResult(rosterRowSchema, {
          ...rowInput,
          student: requireRelation(rowInput.student, "read_section"),
        })
      )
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
  const rows = await client.orm.public.Enrollment.where((x) =>
    and(x.programId.eq(programId), x.status.eq("enrolled"), x.termId.eq(termId))
  )
    .include("student", (student) =>
      student
        .select("name")
        .include("studentProfile", (profile) => profile.select("studentId"))
    )
    .orderBy([(x) => x.enrolledAt.asc()])
    .all();

  return Result.map(
    Result.all(
      rows.map((rowInput) =>
        decodeRowResult(rosterRowSchema, {
          ...rowInput,
          student: requireRelation(rowInput.student, "read_section"),
        })
      )
    ),
    (decoded) =>
      decoded.map((row) => ({
        name: row.student.name,
        studentId: row.student.studentProfile?.studentId ?? "",
      }))
  );
};

const readTermDetail = async (db: DatabaseClient, slug: string) => {
  const row = await db.orm.public.AcademicTerm.where((x) => x.slug.eq(slug))
    .with(termSelect)
    .first();

  return row === null ? Result.succeed(null) : toTermDetail(row);
};

const loadTermDetail = (db: DatabaseClient, slug: string) =>
  Effect.filterOrFail(
    dbResultCall("read_term", async () => await readTermDetail(db, slug)),
    (row): row is NonNullable<typeof row> => row !== null,
    () => academicsNotFoundError("term")
  );

const readSectionDetail = async (db: DatabaseClient, slug: string) => {
  const row = await db.orm.public.Section.where((x) => x.slug.eq(slug))
    .with(sectionSelect)
    .first();

  if (row === null) {
    return Result.succeed(null);
  }

  const section = sectionRecordFor(row, "read_section");

  const [assignments, studentsResult] = await Promise.all([
    db.orm.public.AdviserAssignment.where((x) =>
      and(
        or(
          and(
            x.programId.eq(section.program.id),
            x.termId.eq(section.term.id),
            x.sectionId.eq(null)
          ),
          x.sectionId.eq(row.id)
        ),
        x.status.eq(AdviserAssignmentStatus.active)
      )
    )
      .with(assignmentSelect)
      .all(),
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
        ({ courses, section: sectionRow }) => ({
          ...sectionRow,
          courses,
          students,
        })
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
  const row = await db.orm.public.AdviserAssignment.where((x) =>
    x.slug.eq(slug)
  )
    .with(assignmentSelect)
    .first();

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

const sectionArchiveWhere =
  (archive: string | undefined) => (x: SectionAccessor) => {
    if (archive === "all") {
      return and();
    }

    return archive === "archived"
      ? x.archivedAt.neq(null)
      : x.archivedAt.eq(null);
  };

const termArchiveWhere = (archive: string | undefined) => (x: TermAccessor) => {
  if (archive === "all") {
    return and();
  }

  return archive === "archived"
    ? x.archivedAt.neq(null)
    : x.archivedAt.eq(null);
};

const inactiveProgramWhere = { archivedAt: null } as const;

const escapeLikeValue = (value: string) =>
  value.replaceAll(/[\\%_]/gu, (character) => `\\${character}`);

const searchPatternOf = (search: string) =>
  `%${escapeLikeValue(search.trim())}%`;

const sectionListWhere =
  (filter: {
    archive?: string | undefined;
    programCode: string;
    search: string;
    termCode: string;
  }) =>
  (x: SectionAccessor) => {
    const search = filter.search.trim();
    const pattern = `%${search}%`;
    const code = filter.programCode.trim();
    const termCode = filter.termCode.trim();

    return and(
      sectionArchiveWhere(filter.archive)(x),
      ...(search.length > 0
        ? [
            or(
              x.generatedName.ilike(pattern),
              x.program.some((p) =>
                or(
                  p.name.ilike(pattern),
                  p.slug.ilike(pattern),
                  p.abbreviation.ilike(pattern)
                )
              ),
              x.term.some((t) =>
                or(t.slug.ilike(pattern), t.academicYear.ilike(pattern))
              )
            ),
          ]
        : []),
      ...(code.length > 0
        ? [
            x.program.some((p) =>
              or(p.slug.eq(code.toLowerCase()), p.abbreviation.ilike(code))
            ),
          ]
        : []),
      ...(termCode.length > 0
        ? [
            x.term.some((t) =>
              or(t.slug.eq(termCode), t.academicYear.eq(termCode))
            ),
          ]
        : [])
    );
  };

const termListWhere =
  (filter: { archive?: string | undefined; search: string; state: string }) =>
  (x: TermAccessor) => {
    const search = filter.search.trim();
    const pattern = `%${search}%`;

    return and(
      termArchiveWhere(filter.archive)(x),
      ...(search.length > 0
        ? [
            or(
              x.name.ilike(pattern),
              x.code.ilike(pattern),
              x.slug.ilike(pattern),
              x.academicYear.ilike(pattern)
            ),
          ]
        : []),
      ...(filter.state.length > 0 && filter.state !== "all"
        ? [x.status.eq(termStatusToDb(filter.state))]
        : [])
    );
  };

const createTermInTransaction = async (
  tx: Tx,
  input: Parameters<Service["createTerm"]>[0]
) => {
  const institutionResult = await ensureInstitution(tx);

  if (Result.isFailure(institutionResult)) {
    return Result.fail(institutionResult.failure);
  }

  const institution = institutionResult.success;
  const slug = termSlugFor(input.code, input.name);
  const parts = parseTermParts(input.code, input.name);

  const duplicate = await tx.orm.public.AcademicTerm.where((x) =>
    or(
      x.slug.eq(slug),
      and(
        x.academicYear.eq(parts.academicYear),
        x.institutionId.eq(institution.id),
        x.semester.eq(parts.semester)
      )
    )
  ).first();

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

  const term = await tx.orm.public.AcademicTerm.create({
    academicYear: parts.academicYear,
    code: input.code,
    createdById: toBigIntId(input.actorId),
    endDate: isoDate(input.endsAt),
    institutionId: institution.id,
    name: input.name,
    semester: parts.semester,
    slug,
    startDate: isoDate(input.startsAt),
    status: "upcoming",
    updatedById: toBigIntId(input.actorId),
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
  const term = await tx.orm.public.AcademicTerm.where((x) =>
    x.slug.eq(slug)
  ).first();

  if (term === null) {
    throw academicsNotFoundError("term_unknown");
  }

  return decodeRowResult(termStateSchema, term);
};

const setTermStateInTransaction = Effect.fn(
  "academics.setTermStateInTransaction"
)(function* setTermStateInTransaction(
  tx: Tx,
  input: Parameters<Service["setTermState"]>[0]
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
    const updatedRow = await tx.orm.public.AcademicTerm.where((x) =>
      x.id.eq(term.id)
    ).updateFirst({ status: "closed", updatedById: toBigIntId(input.actorId) });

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
  input: Parameters<Service["updateTerm"]>[0]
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

  const duplicate = await tx.orm.public.AcademicTerm.where((x) =>
    and(
      not(x.id.eq(term.id)),
      or(
        x.slug.eq(slug),
        and(
          x.academicYear.eq(parts.academicYear),
          x.institutionId.eq(term.institutionId),
          x.semester.eq(parts.semester)
        )
      )
    )
  ).first();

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

  const updatedRow = await tx.orm.public.AcademicTerm.where((x) =>
    x.id.eq(term.id)
  ).updateFirst({
    academicYear: parts.academicYear,
    code: input.code,
    endDate: isoDate(input.endsAt),
    name: input.name,
    semester: parts.semester,
    slug,
    startDate: isoDate(input.startsAt),
    updatedById: toBigIntId(input.actorId),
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

  const sections = await tx.orm.public.Section.where((x) =>
    and(x.archivedAt.eq(null), x.termId.eq(term.id))
  )
    .aggregate((a) => ({ total: a.count() }))
    .then((r) => r.total);

  if (sections > 0) {
    throw academicsConflictError("term_has_sections");
  }

  const updatedRow = await tx.orm.public.AcademicTerm.where((x) =>
    x.id.eq(term.id)
  ).updateFirst({
    archivedAt: new Date(),
    archivedById: toBigIntId(input.actorId),
    archiveReason: input.reason.length > 0 ? input.reason : null,
    updatedById: toBigIntId(input.actorId),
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

  const updatedRow = await tx.orm.public.AcademicTerm.where((x) =>
    x.id.eq(term.id)
  ).updateFirst({
    archivedAt: null,
    archivedById: null,
    archiveReason: null,
    updatedById: toBigIntId(input.actorId),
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
  input: Parameters<Service["createSection"]>[0]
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

  const duplicate = await tx.orm.public.Section.where((x) =>
    and(
      x.programId.eq(program.id),
      x.sectionIdentifier.eq(identifier),
      x.termId.eq(term.id),
      x.yearLevel.eq(yearLevel)
    )
  ).first();

  if (duplicate) {
    throw academicsValidationError("section_duplicate", { code });
  }

  const sectionRow = await tx.orm.public.Section.create({
    createdById: toBigIntId(input.actorId),
    generatedName: code,
    programId: program.id,
    sectionIdentifier: identifier,
    slug: sectionSlugFor(code),
    termId: term.id,
    updatedById: toBigIntId(input.actorId),
    yearLevel,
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
  const section = await tx.orm.public.Section.where((x) => x.slug.eq(slug))
    .include("program", (r) => r.select("ojtStartYear"))
    .include("term", (r) => r.select("archivedAt"))
    .first();

  if (section === null) {
    throw academicsNotFoundError("section_unknown");
  }

  return decodeRowResult(sectionTxSchema, {
    ...section,
    program: requireRelation(section.program, "read_section"),
    term: requireRelation(section.term, "read_section"),
  });
};

const updateSectionInTransaction = async (
  tx: Tx,
  input: Parameters<Service["updateSection"]>[0]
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

  const { yearLevel } = parsed;

  if (yearLevel !== section.program.ojtStartYear) {
    throw academicsValidationError("section_year_mismatch");
  }

  const duplicate = await tx.orm.public.Section.where((x) =>
    and(
      not(x.id.eq(section.id)),
      x.programId.eq(section.programId),
      x.sectionIdentifier.eq(parsed.identifier),
      x.termId.eq(section.termId),
      x.yearLevel.eq(yearLevel)
    )
  ).first();

  if (duplicate) {
    throw academicsConflictError("section_code_exists");
  }

  await tx.orm.public.Section.where((x) => x.id.eq(section.id)).updateFirst({
    generatedName: parsed.normalized,
    sectionIdentifier: parsed.identifier,
    updatedById: toBigIntId(input.actorId),
    yearLevel: parsed.yearLevel,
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

  const assignments = await tx.orm.public.AdviserAssignment.where((x) =>
    and(x.sectionId.eq(section.id), x.status.eq(AdviserAssignmentStatus.active))
  )
    .aggregate((a) => ({ total: a.count() }))
    .then((r) => r.total);

  if (assignments > 0) {
    throw academicsConflictError("section_has_courses");
  }

  await tx.orm.public.Section.where((x) => x.id.eq(section.id)).updateFirst({
    archivedAt: new Date(),
    archivedById: toBigIntId(input.actorId),
    archiveReason: input.reason.length > 0 ? input.reason : null,
    status: "archived",
    updatedById: toBigIntId(input.actorId),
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

  await tx.orm.public.Section.where((x) => x.id.eq(section.id)).updateFirst({
    archivedAt: null,
    archivedById: null,
    archiveReason: null,
    status: "active",
    updatedById: toBigIntId(input.actorId),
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
  const row = await tx.orm.public.AdviserAssignment.where((x) =>
    x.slug.eq(slug)
  )
    .include("adviser", (adviser) => adviser.select("name"))
    .include("section", (section) =>
      section
        .include("program", (program) => program.select("id", "slug"))
        .include("term", (term) => term.select("archivedAt", "slug", "status"))
    )
    .first();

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

  const existing = await tx.orm.public.AdviserAssignment.where((x) =>
    and(
      x.programId.eq(input.programId),
      x.sectionId.eq(null),
      x.status.eq("active"),
      x.termId.eq(input.termId)
    )
  ).first();

  if (existing !== null) {
    if (existing.adviserId === adviser.id) {
      return Result.succeed({ created: false, slug: existing.slug });
    }

    throw academicsConflictError("program_adviser_exists");
  }

  const createdRow = await tx.orm.public.AdviserAssignment.create({
    adviserId: adviser.id,
    assignedById: actorBigInt(input.actorId),
    programId: input.programId,
    sectionId: null,
    slug: randomUUID(),
    status: "active",
    termId: input.termId,
    yearLevel: input.yearLevel,
  });

  const createdResult = decodeRowResult(slugRowSchema, createdRow);

  if (Result.isFailure(createdResult)) {
    return Result.fail(createdResult.failure);
  }

  return Result.succeed({ created: true, slug: createdResult.success.slug });
};

const assignProgramAdviserInTransaction = async (
  tx: Tx,
  input: Parameters<Service["assignProgramAdviser"]>[0]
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
  const sectionRow = await tx.orm.public.Section.where((x) =>
    x.slug.eq(input.sectionId)
  ).first();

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
  const { programId } = existing;

  const [programRow, termRow, formerRow, nextRow] = await Promise.all([
    programId === null
      ? Promise.resolve(null)
      : tx.orm.public.Program.where((x) => x.id.eq(programId)).first(),
    tx.orm.public.AcademicTerm.where((x) => x.id.eq(existing.termId)).first(),
    tx.orm.public.User.where((x) => x.id.eq(existing.adviserId)).first(),
    tx.orm.public.User.where((x) => x.id.eq(nextAdviserId)).first(),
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
  const where: PlacementCondition = (x) =>
    and(
      x.adviserId.eq(existing.adviserId),
      or(
        x.enrollment.some((r) => r.termId.eq(existing.termId)),
        x.section.some((r) => r.termId.eq(existing.termId))
      ),
      x.status.in([
        PlacementStatus.pending_requirements,
        PlacementStatus.pending_deployment,
        PlacementStatus.active,
        PlacementStatus.inactive,
        PlacementStatus.pending_completion_review,
      ]),
      ...(existing.sectionId === null
        ? []
        : [x.sectionId.eq(existing.sectionId)]),
      ...(existing.programId === null
        ? []
        : [x.programId.eq(existing.programId)])
    );

  return await tx.orm.public.Placement.where(where).updateAll({
    adviserId: nextAdviserId,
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

  await tx.orm.public.AdviserAssignment.where((x) =>
    x.id.eq(existing.id)
  ).updateFirst({
    revokeReason: reason,
    revokedAt: new Date(),
    status: "superseded",
  });

  const createdRow = await tx.orm.public.AdviserAssignment.create({
    adviserId: adviser.id,
    assignedById: actorBigInt(input.actorId),
    programId: existing.programId,
    sectionId: existing.sectionId,
    slug: randomUUID(),
    status: "active",
    termId: existing.termId,
    yearLevel: existing.yearLevel,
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
    await tx.orm.public.Notification.createAll(notices);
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

  const enrollmentWhere = (x: EnrollmentAccessor) => {
    if (existing.sectionId !== null) {
      return and(
        x.status.eq(EnrollmentStatus.enrolled),
        x.sectionId.eq(existing.sectionId)
      );
    }

    if (existing.programId === null) {
      return and(x.status.eq(EnrollmentStatus.enrolled), x.sectionId.eq(-1n));
    }

    return and(
      x.status.eq(EnrollmentStatus.enrolled),
      x.programId.eq(existing.programId),
      x.termId.eq(existing.termId)
    );
  };

  const placementWhere: PlacementCondition = (x) => {
    if (existing.sectionId !== null) {
      return and(
        x.status.eq(PlacementStatus.active),
        x.sectionId.eq(existing.sectionId)
      );
    }

    if (existing.programId === null) {
      return and(x.status.eq(PlacementStatus.active), x.sectionId.eq(-1n));
    }

    return and(
      x.status.eq(PlacementStatus.active),
      x.programId.eq(existing.programId)
    );
  };

  if (existing.sectionId !== null) {
    const [enrollments, placements] = await Promise.all([
      tx.orm.public.Enrollment.where(enrollmentWhere)
        .aggregate((a) => ({ total: a.count() }))
        .then((r) => r.total),
      tx.orm.public.Placement.where(placementWhere)
        .aggregate((a) => ({ total: a.count() }))
        .then((r) => r.total),
    ]);

    if (enrollments > 0 || placements > 0) {
      throw academicsConflictError("section_course_in_use");
    }
  }

  await tx.orm.public.AdviserAssignment.where((x) =>
    x.id.eq(existing.id)
  ).updateFirst({
    revokeReason: input.reason.length > 0 ? input.reason : null,
    revokedAt: new Date(),
    status: "revoked",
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
    const active = await tx.orm.public.AdviserAssignment.where((x) =>
      and(
        x.programId.eq(existing.programId),
        x.sectionId.eq(null),
        x.status.eq("active"),
        x.termId.eq(existing.termId)
      )
    ).first();

    if (active !== null) {
      throw academicsConflictError("program_adviser_exists");
    }
  }

  await tx.orm.public.AdviserAssignment.where((x) =>
    x.id.eq(existing.id)
  ).updateFirst({ revokeReason: null, revokedAt: null, status: "active" });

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

const programAssignmentSectionSelect = (
  q: Database["orm"]["public"]["Section"]
) =>
  q
    .select(
      "archivedAt",
      "generatedName",
      "id",
      "programId",
      "sectionIdentifier",
      "slug",
      "termId",
      "yearLevel"
    )
    .include("program", (r) => r.select("id", "slug"))
    .include("term", (r) => r.select("archivedAt", "slug", "status"));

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
  const { sectionId } = input;

  if (sectionId !== undefined) {
    return await tx.orm.public.Section.where((x) => x.slug.eq(sectionId))
      .with(programAssignmentSectionSelect)
      .first();
  }

  const { programId, termId } = assignment;

  if (programId === null) {
    return null;
  }

  const enrollment = await tx.orm.public.Enrollment.where((x) =>
    and(
      x.programId.eq(programId),
      x.status.eq(EnrollmentStatus.enrolled),
      x.studentId.eq(input.studentId),
      x.termId.eq(termId)
    )
  )
    .include("section", (r) =>
      r
        .select(
          "archivedAt",
          "generatedName",
          "id",
          "programId",
          "sectionIdentifier",
          "slug",
          "termId",
          "yearLevel"
        )
        .include("program", (p) => p.select("id", "slug"))
        .include("term", (t) => t.select("archivedAt", "slug", "status"))
    )
    .first();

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

  const term = requireRelation(sectionRow.term, "assign_section_course");
  const program = requireRelation(sectionRow.program, "assign_section_course");

  assertSelectableSection({
    archivedAt: sectionRow.archivedAt,
    term,
  });

  return {
    archivedAt: sectionRow.archivedAt,
    generatedName: sectionRow.generatedName,
    id: sectionRow.id,
    program,
    programId: sectionRow.programId,
    sectionIdentifier: sectionRow.sectionIdentifier,
    slug: sectionRow.slug,
    term,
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

type EnrollmentRecord = Schema.Schema.Type<
  typeof enrollmentLookupSchema
> | null;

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
  const placements = await tx.orm.public.Placement.where((x) =>
    and(x.status.eq(PlacementStatus.active), x.studentId.eq(studentId))
  )
    .aggregate((a) => ({ total: a.count() }))
    .then((r) => r.total);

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

  const existingRow = await tx.orm.public.Enrollment.where((x) =>
    and(x.studentId.eq(student.id), x.termId.eq(assignment.termId))
  ).first();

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

  const enrollmentRow = await tx.orm.public.Enrollment.upsert({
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
    conflictOn: ["studentId", "termId"],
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
  const program = await db.orm.public.Program.where((x) => x.slug.eq(slug))
    .with(programSelect)
    .first();

  if (program === null) {
    throw academicsNotFoundError("program");
  }

  return toProgramRow(program);
};

const livePlacementCountFor = async (db: DatabaseClient, programId: bigint) =>
  await db.orm.public.Placement.where((x) =>
    and(x.programId.eq(programId), x.status.eq(PlacementStatus.active))
  )
    .aggregate((a) => ({ total: a.count() }))
    .then((r) => r.total);

const livePlacementCountsFor = async (
  db: DatabaseClient,
  programIds: readonly bigint[]
) => {
  const uniqueProgramIds = [...new Set(programIds)];

  if (uniqueProgramIds.length === 0) {
    return new Map<bigint, number>();
  }

  const grouped = await db.orm.public.Placement.where((x) =>
    and(x.programId.in(uniqueProgramIds), x.status.eq(PlacementStatus.active))
  )
    .groupBy("programId")
    .aggregate((a) => ({ total: a.count() }));

  return new Map(grouped.map((row) => [row.programId, row.total]));
};

const programTermKey = (programId: bigint, termId: bigint) =>
  `${String(programId)}:${String(termId)}`;

const enrollmentCountsForProgramTerms = async (
  db: DatabaseClient,
  pairs: readonly { programId: bigint; termId: bigint }[]
) => {
  const programIds = [...new Set(pairs.map((pair) => pair.programId))];
  const termIds = [...new Set(pairs.map((pair) => pair.termId))];

  if (programIds.length === 0 || termIds.length === 0) {
    return new Map<string, number>();
  }

  const grouped = await db.orm.public.Enrollment.where((x) =>
    and(
      x.programId.in(programIds),
      x.termId.in(termIds),
      x.status.eq(EnrollmentStatus.enrolled)
    )
  )
    .groupBy("programId", "termId")
    .aggregate((a) => ({ total: a.count() }));

  return new Map(
    grouped.map((row) => [programTermKey(row.programId, row.termId), row.total])
  );
};

const activeAssignmentWhere = (x: AssignmentAccessor) =>
  and(
    or(x.sectionId.eq(null), not(x.sectionId.eq(null))),
    x.status.eq(AdviserAssignmentStatus.active)
  );

const sectionCourseListWhere = (
  search: string,
  matchingAdviserIds: bigint[]
) => {
  if (search.length === 0) {
    return activeAssignmentWhere;
  }

  const pattern = `%${search}%`;

  const programSearch = (x: ProgramAccessor) =>
    or(
      x.slug.ilike(pattern),
      x.abbreviation.ilike(pattern),
      x.name.ilike(pattern)
    );

  const termSearch = (x: TermAccessor) =>
    or(x.slug.ilike(pattern), x.academicYear.ilike(pattern));

  return (x: AssignmentAccessor) =>
    and(
      activeAssignmentWhere(x),
      or(
        x.program.some(programSearch),
        x.section.some((s) => s.program.some(programSearch)),
        x.term.some(termSearch),
        x.section.some((s) => s.generatedName.ilike(pattern)),
        x.section.some((s) => s.term.some(termSearch)),
        ...(matchingAdviserIds.length > 0
          ? [x.adviserId.in(matchingAdviserIds)]
          : [])
      )
    );
};

const enrollmentCountsFor = async (
  db: DatabaseClient,
  sectionIds: bigint[]
) => {
  if (sectionIds.length === 0) {
    return Result.succeed(new Map<bigint | null, number>());
  }

  const grouped = await db.orm.public.Enrollment.where((x) =>
    and(x.sectionId.in(sectionIds), x.status.eq(EnrollmentStatus.enrolled))
  )
    .groupBy("sectionId")
    .aggregate((a) => ({ total: a.count() }));

  return Result.succeed(
    new Map(grouped.map((row) => [row.sectionId, row.total]))
  );
};

const readSectionCourseList = async (db: DatabaseClient, rawSearch: string) => {
  const search = rawSearch.trim();

  const matchingRows =
    search.length === 0
      ? []
      : await db.orm.public.User.where((x) => x.name.ilike(`%${search}%`))
          .select("id")
          .all();

  const matchingIdsResult = Result.map(
    Result.all(matchingRows.map((row) => decodeRowResult(idRowSchema, row))),
    (decoded) => decoded.map((row) => row.id)
  );

  if (Result.isFailure(matchingIdsResult)) {
    return Result.fail(matchingIdsResult.failure);
  }

  const where = sectionCourseListWhere(search, matchingIdsResult.success);

  const rows = await db.orm.public.AdviserAssignment.where(where)
    .with(assignmentSelect)
    .orderBy([(x) => x.termId.desc(), (x) => x.programId.asc()])
    .all();

  const sectionIds = rows.flatMap((row) =>
    row.sectionId === null ? [] : [row.sectionId]
  );

  const [countsResult, programCounts] = await Promise.all([
    enrollmentCountsFor(db, sectionIds),
    enrollmentCountsForProgramTerms(
      db,
      rows.flatMap((row) =>
        row.sectionId === null && row.programId !== null
          ? [{ programId: row.programId, termId: row.termId }]
          : []
      )
    ),
  ]);

  return countsResult.pipe(
    Result.flatMap((counts) =>
      Result.all(
        rows.map((row) => {
          let studentCount = 0;

          if (row.sectionId !== null) {
            studentCount = counts.get(row.sectionId) ?? 0;
          } else if (row.programId !== null) {
            studentCount =
              programCounts.get(programTermKey(row.programId, row.termId)) ?? 0;
          }

          return Result.map(
            coursePartsFor(row, studentCount),
            toSectionCourseListRow
          );
        })
      )
    )
  );
};

const readSectionCourseListPage = async (
  db: DatabaseClient,
  rawSearch: string,
  pageInput: PageInput
): Promise<Result.Result<PageResult<SectionCourseListRow>, RowDecodeError>> => {
  const search = rawSearch.trim();

  const matchingRows =
    search.length === 0
      ? []
      : await db.orm.public.User.where((x) => x.name.ilike(`%${search}%`))
          .select("id")
          .all();

  const matchingIdsResult = Result.map(
    Result.all(matchingRows.map((row) => decodeRowResult(idRowSchema, row))),
    (decoded) => decoded.map((row) => row.id)
  );

  if (Result.isFailure(matchingIdsResult)) {
    return Result.fail(matchingIdsResult.failure);
  }

  const base = db.orm.public.AdviserAssignment.where(
    sectionCourseListWhere(search, matchingIdsResult.success)
  );
  const counted = await base.aggregate((aggregate) => ({
    total: aggregate.count(),
  }));
  const window = pageWindowOf(pageInput, counted.total);
  const rows =
    counted.total === 0
      ? []
      : await base
          .with(assignmentSelect)
          .orderBy([
            (x) => x.termId.desc(),
            (x) => x.programId.asc(),
            (x) => x.id.asc(),
          ])
          .offset(window.offset)
          .limit(window.limit)
          .all();

  const sectionIds = rows.flatMap((row) =>
    row.sectionId === null ? [] : [row.sectionId]
  );

  const [countsResult, programCounts] = await Promise.all([
    enrollmentCountsFor(db, sectionIds),
    enrollmentCountsForProgramTerms(
      db,
      rows.flatMap((row) =>
        row.sectionId === null && row.programId !== null
          ? [{ programId: row.programId, termId: row.termId }]
          : []
      )
    ),
  ]);

  return countsResult.pipe(
    Result.flatMap((counts) =>
      Result.all(
        rows.map((row) => {
          let studentCount = 0;

          if (row.sectionId !== null) {
            studentCount = counts.get(row.sectionId) ?? 0;
          } else if (row.programId !== null) {
            studentCount =
              programCounts.get(programTermKey(row.programId, row.termId)) ?? 0;
          }

          return Result.map(
            coursePartsFor(row, studentCount),
            toSectionCourseListRow
          );
        })
      )
    ),
    Result.map((mapped) =>
      pageResultOf(mapped, pageInput, counted.total, window)
    )
  );
};
const readProgramAdviserList = async (db: DatabaseClient) =>
  await db.orm.public.AdviserAssignment.where((x) =>
    and(x.programId.neq(null), x.sectionId.eq(null), x.status.eq("active"))
  )
    .select("adviserId", "slug", "termId")
    .include("adviser", (r) => r.select("name"))
    .include("program", (r) => r.select("id", "name", "slug"))
    .include("term", (r) => r.select("slug"))
    .orderBy([(x) => x.termId.desc(), (x) => x.programId.asc()])
    .all();

const readAdviserScope = async (db: DatabaseClient, adviserId: string) => {
  const id = toBigIntId(adviserId);

  if (id === null) {
    return [];
  }

  const rows = await db.orm.public.AdviserAssignment.where((x) =>
    and(x.adviserId.eq(id), x.revokedAt.eq(null), x.status.eq("active"))
  )
    .include("program", (program) => program.select("slug"))
    .include("section", (section) =>
      section
        .select("slug")
        .include("program", (sectionProgram) => sectionProgram.select("slug"))
    )
    .include("term", (term) => term.select("slug"))
    .all();

  return rows
    .map((row) => ({
      programCode: row.program?.slug ?? row.section?.program?.slug ?? "",
      sectionId: row.sectionId === null ? null : (row.section?.slug ?? null),
      termCode: row.term?.slug ?? "",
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

  const rows = await db.orm.public.Enrollment.where((x) => x.studentId.eq(id))
    .include("program", (r) => r.select("slug"))
    .include("section", (r) => r.select("slug"))
    .include("term", (r) => r.select("slug"))
    .all();

  return rows
    .filter((row) => row.program !== null && row.term !== null)
    .map((row) => ({
      programCode: row.program?.slug ?? "",
      sectionId: row.section?.slug ?? null,
      termCode: row.term?.slug ?? "",
    }));
};

const setProgramHoursTargetInTransaction = async (
  tx: Tx,
  input: Parameters<Service["setProgramHoursTarget"]>[0]
) => {
  const programRow = await tx.orm.public.Program.where((x) =>
    x.slug.eq(input.id)
  )
    .with(programSelect)
    .first();

  if (programRow === null) {
    throw academicsNotFoundError("program");
  }

  const programResult = decodeRowResult(
    programRecordSchema,
    programRecordFor(programRow)
  );

  if (Result.isFailure(programResult)) {
    return Result.fail(programResult.failure);
  }

  const program = programResult.success;

  if (input.actorRole !== "admin") {
    throw academicsForbiddenError("action_not_allowed");
  }

  await tx.orm.public.Program.where((x) => x.id.eq(program.id)).updateFirst({
    requiredHoursDefault: Math.round(input.minutes / 60),
    updatedById: toBigIntId(input.actorId),
  });

  const updatedRow = requireRelation(
    await tx.orm.public.Program.where((x) => x.id.eq(program.id))
      .with(programSelect)
      .first(),
    "set_program_hours_target"
  );

  const updatedResult = decodeRowResult(
    programRecordSchema,
    programRecordFor(updatedRow)
  );

  if (Result.isFailure(updatedResult)) {
    return Result.fail(updatedResult.failure);
  }

  const updated = updatedResult.success;

  return Result.map(toProgramRow(updatedRow), (value) =>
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
  input: Parameters<Service["setProgramOjtStart"]>[0]
) => {
  const programRow = await tx.orm.public.Program.where((x) =>
    x.slug.eq(input.id)
  ).first();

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

  const updatedRow = await tx.orm.public.Program.where((x) =>
    x.id.eq(program.id)
  ).updateFirst({
    ojtStartYear: input.ojtStartYear,
    updatedById: toBigIntId(input.actorId),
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

const operationalEnrollmentWhere = (term: string, search: string) => {
  const query = search.trim();
  const pattern = searchPatternOf(query);
  const yearLevels = [1, 2, 3, 4].filter((level) =>
    String(level).includes(query)
  );

  return (x: EnrollmentAccessor) =>
    and(
      x.term.some((t) => and(t.slug.eq(term), t.archivedAt.eq(null))),
      x.status.eq(EnrollmentStatus.enrolled),
      x.student.some((r) => and(r.role.eq("student"), r.archivedAt.eq(null))),
      ...(query.length > 0
        ? [
            or(
              x.student.some((student) =>
                and(
                  student.role.eq("student"),
                  student.archivedAt.eq(null),
                  or(
                    student.name.ilike(pattern),
                    student.studentProfile.some((profile) =>
                      profile.studentId.ilike(pattern)
                    )
                  )
                )
              ),
              x.program.some((program) => program.name.ilike(pattern)),
              x.section.some((section) => section.generatedName.ilike(pattern)),
              ...(yearLevels.length > 0 ? [x.yearLevel.in(yearLevels)] : [])
            ),
          ]
        : [])
    );
};
const readOperationalRowsPage = async (
  db: DatabaseClient,
  term: string,
  kind: "enrollments" | "assignments",
  search: string,
  pageInput: PageInput
) => {
  if (kind === "enrollments") {
    const base = db.orm.public.Enrollment.where(
      operationalEnrollmentWhere(term, search)
    );
    const counted = await base.aggregate((aggregate) => ({
      total: aggregate.count(),
    }));
    const window = pageWindowOf(pageInput, counted.total);
    const rows =
      counted.total === 0
        ? []
        : await base
            .select("yearLevel")
            .include("student", (student) =>
              student
                .select("name")
                .include("studentProfile", (profile) =>
                  profile.select("studentId")
                )
            )
            .include("program", (r) => r.select("name"))
            .include("section", (r) => r.select("generatedName"))
            .orderBy([(x) => x.student.name.asc(), (x) => x.id.asc()])
            .offset(window.offset)
            .limit(window.limit)
            .all();
    const mapped = rows.map((row) => {
      const student = requireRelation(row.student, "list_enrollments");
      const program = requireRelation(row.program, "list_enrollments");

      return [
        student.studentProfile?.studentId ?? "",
        student.name,
        program.name,
        String(row.yearLevel),
        row.section?.generatedName ?? "",
      ];
    });

    return Result.succeed(
      pageResultOf(mapped, pageInput, counted.total, window)
    );
  }

  const query = search.trim();
  const pattern = searchPatternOf(query);
  const searchFilter =
    query.length === 0
      ? db.raw.sql`TRUE`.returns("pg/bool@1")
      : db.raw
          .sql`(p."abbreviation" ILIKE ${pattern} OR p."name" ILIKE ${pattern} OR u."name" ILIKE ${pattern})`.returns(
          "pg/bool@1"
        );
  const baseFrom = db.raw.sql`
    FROM "public"."adviser_assignments" AS aa
    JOIN "public"."academic_terms" AS t ON t."id" = aa."term_id"
    JOIN "public"."programs" AS p ON p."id" = aa."program_id"
    JOIN "public"."users" AS u ON u."id" = aa."adviser_id"
    WHERE t."slug" = ${term}
      AND t."archived_at" IS NULL
      AND aa."status" = 'active'::"AdviserAssignmentStatus"
      AND aa."revoked_at" IS NULL
      AND aa."program_id" IS NOT NULL
      AND u."role" = 'adviser'::"UserRole"
      AND u."archived_at" IS NULL
      AND ${searchFilter}
  `.returns("pg/bool@1");

  const counted = await db.query(
    db.raw.sql`
      SELECT COUNT(*)::int AS "total"
      FROM (
        SELECT DISTINCT ON (aa."program_id", aa."adviser_id")
          aa."id" AS "id"
        ${baseFrom}
        ORDER BY aa."program_id" ASC, aa."adviser_id" ASC, aa."id" ASC
      ) AS deduped
    `
      .returnsRow({ total: "pg/int4@1" })
      .build()
  );
  const total = counted[0]?.total ?? 0;
  const window = pageWindowOf(pageInput, total);
  const rows =
    total === 0
      ? []
      : await db.query(
          db.raw.sql`
            SELECT
              deduped."programCode",
              deduped."programName",
              deduped."adviserName"
            FROM (
              SELECT DISTINCT ON (aa."program_id", aa."adviser_id")
                aa."id" AS "id",
                p."abbreviation" AS "programCode",
                p."name" AS "programName",
                u."name" AS "adviserName"
              ${baseFrom}
              ORDER BY aa."program_id" ASC, aa."adviser_id" ASC, aa."id" ASC
            ) AS deduped
            ORDER BY deduped."programName" ASC, deduped."id" ASC
            LIMIT ${window.limit} OFFSET ${window.offset}
          `
            .returnsRow({
              adviserName: "pg/text@1",
              programCode: "pg/text@1",
              programName: "pg/text@1",
            })
            .build()
        );

  return Result.succeed(
    pageResultOf(
      rows.map((row) => [row.programCode, row.programName, row.adviserName]),
      pageInput,
      total,
      window
    )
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

        const rows = await db.orm.public.AuditLog.where((x) =>
          and(
            x.entityType.eq(targetType),
            numeric === null
              ? x.entitySlug.eq(targetId)
              : x.entityId.eq(numeric)
          )
        )
          .orderBy([(x) => x.createdAt.desc()])
          .limit(20)
          .all();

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
          if (kind === "enrollments") {
            const rows = await db.orm.public.Enrollment.where((x) =>
              and(
                x.term.some((t) => and(t.slug.eq(term), t.archivedAt.eq(null))),
                x.status.eq(EnrollmentStatus.enrolled),
                x.student.some((r) =>
                  and(r.role.eq("student"), r.archivedAt.eq(null))
                )
              )
            )
              .select("yearLevel")
              .include("student", (student) =>
                student
                  .select("name")
                  .include("studentProfile", (profile) =>
                    profile.select("studentId")
                  )
              )
              .include("program", (r) => r.select("name"))
              .include("section", (r) => r.select("generatedName"))
              .orderBy([(x) => x.student.name.asc(), (x) => x.id.asc()])
              .all();

            return Result.succeed(
              rows.map((row) => {
                const student = requireRelation(
                  row.student,
                  "list_enrollments"
                );

                const program = requireRelation(
                  row.program,
                  "list_enrollments"
                );

                return [
                  student.studentProfile?.studentId ?? "",
                  student.name,
                  program.name,
                  String(row.yearLevel),
                  row.section?.generatedName ?? "",
                ];
              })
            );
          }

          const rows = await db.orm.public.AdviserAssignment.where((x) =>
            and(
              x.term.some((t) => and(t.slug.eq(term), t.archivedAt.eq(null))),
              x.status.eq(AdviserAssignmentStatus.active),
              x.revokedAt.eq(null),
              x.programId.neq(null),
              x.adviser.some((r) =>
                and(r.role.eq("adviser"), r.archivedAt.eq(null))
              )
            )
          )
            .include("adviser", (r) => r.select("name"))
            .include("program", (r) => r.select("name", "abbreviation"))
            .orderBy([(x) => x.program.name.asc(), (x) => x.id.asc()])
            .all();

          const seen = new Set<string>();

          return Result.succeed(
            rows.flatMap((row) => {
              const adviser = requireRelation(
                row.adviser,
                "list_program_advisers"
              );

              const program = requireRelation(
                row.program,
                "list_program_advisers"
              );

              const key = `${String(program.abbreviation)}:${String(row.adviserId)}`;

              if (seen.has(key)) {
                return [];
              }

              seen.add(key);

              return [[program.abbreviation, program.name, adviser.name]];
            })
          );
        }
      ),
    operationalRowsPage: (term, kind, search, pageInput) =>
      dbResultCall(
        kind === "enrollments" ? "list_enrollments" : "list_program_advisers",
        async () =>
          await readOperationalRowsPage(db, term, kind, search, pageInput)
      ),
    listProgramAdvisers: dbResultCall("list_program_advisers", async () => {
      const rows = await readProgramAdviserList(db);

      const studentCounts = await enrollmentCountsForProgramTerms(
        db,
        rows.flatMap((row) =>
          row.program === null
            ? []
            : [{ programId: row.program.id, termId: row.termId }]
        )
      );

      return Result.succeed(
        rows.map((row) => ({
          adviserId: String(row.adviserId),
          adviserName: requireRelation(row.adviser, "list_program_advisers")
            .name,
          id: row.slug,
          programCode: row.program?.slug ?? "",
          programName: row.program?.name ?? "",
          studentCount:
            row.program === null
              ? 0
              : (studentCounts.get(
                  programTermKey(row.program.id, row.termId)
                ) ?? 0),
          termCode: requireRelation(row.term, "list_program_advisers").slug,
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
          await db.orm.public.AcademicTerm.where((x) =>
            and(x.archivedAt.eq(null), x.status.eq("active"))
          )
            .with(termSelect)
            .orderBy([(x) => x.startDate.desc()])
            .first(),
      }),
      (row) =>
        row === null
          ? Effect.succeed(null)
          : Effect.flatMap(
              decodeRowEffect(termRecordSchema, termRecordFor(row), (cause) =>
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
      const rows = await db.orm.public.User.where((x) =>
        and(x.archivedAt.eq(null), x.role.eq("adviser"), x.status.eq("active"))
      )
        .select("email", "id", "name")
        .orderBy([(x) => x.name.asc()])
        .all();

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
      const programs = await db.orm.public.Program.where(inactiveProgramWhere)
        .with(programSelect)
        .orderBy([(x) => x.slug.asc()])
        .all();

      const counts = await livePlacementCountsFor(
        db,
        programs.map((program) => program.id)
      );

      return Result.all(
        programs.map((program) =>
          toCourseRow(programRecordFor(program), counts.get(program.id) ?? 0)
        )
      );
    }),

    listPrograms: dbResultCall("list_programs", async () => {
      const rows = await db.orm.public.Program.where(inactiveProgramWhere)
        .with(programSelect)
        .orderBy([(x) => x.slug.asc()])
        .all();

      return Result.all(rows.map(toProgramRow));
    }),

    listSectionCourses: (filter) =>
      dbResultCall(
        "list_section_courses",
        async () => await readSectionCourseList(db, filter.search)
      ),

    listSectionCoursesPage: (filter, page) =>
      dbResultCall(
        "list_section_courses",
        async () => await readSectionCourseListPage(db, filter.search, page)
      ),

    listSections: (filter) =>
      dbResultCall("list_sections", async () => {
        const rows = await db.orm.public.Section.where(sectionListWhere(filter))
          .with(sectionSelect)
          .orderBy([(x) => x.generatedName.asc(), (x) => x.id.asc()])
          .limit(100)
          .all();

        return Result.all(rows.map(toSectionRow));
      }),

    listSectionsPage: (filter, pageInput) =>
      dbResultCall("list_sections", async () => {
        const base = db.orm.public.Section.where(sectionListWhere(filter));
        const counted = await base.aggregate((aggregate) => ({
          total: aggregate.count(),
        }));
        const window = pageWindowOf(pageInput, counted.total);
        const rows =
          counted.total === 0
            ? []
            : await base
                .with(sectionSelect)
                .orderBy([(x) => x.generatedName.asc(), (x) => x.id.asc()])
                .offset(window.offset)
                .limit(window.limit)
                .all();

        return Result.map(Result.all(rows.map(toSectionRow)), (mapped) =>
          pageResultOf(mapped, pageInput, counted.total, window)
        );
      }),
    listTermRanges: dbResultCall("list_term_ranges", async () => {
      const institutionResult = await ensureInstitution(db);

      if (Result.isFailure(institutionResult)) {
        return Result.fail(institutionResult.failure);
      }

      const rows = await db.orm.public.AcademicTerm.where((x) =>
        x.institutionId.eq(institutionResult.success.id)
      )
        .select("endDate", "id", "slug", "startDate")
        .orderBy([(x) => x.startDate.desc()])
        .all();

      return Result.map(
        Result.all(
          rows.map((rowInput) =>
            decodeRowResult(termRangeRowSchema, {
              ...rowInput,
              endDate: new Date(rowInput.endDate),
              startDate: new Date(rowInput.startDate),
            })
          )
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
        const rows = await db.orm.public.AcademicTerm.where(
          termListWhere(filter)
        )
          .with(termSelect)
          .orderBy([(x) => x.startDate.desc(), (x) => x.id.desc()])
          .limit(100)
          .all();

        return Result.all(rows.map(toTermRow));
      }),

    listTermsPage: (filter, pageInput) =>
      dbResultCall("list_terms", async () => {
        const base = db.orm.public.AcademicTerm.where(termListWhere(filter));
        const counted = await base.aggregate((aggregate) => ({
          total: aggregate.count(),
        }));
        const window = pageWindowOf(pageInput, counted.total);
        const rows =
          counted.total === 0
            ? []
            : await base
                .with(termSelect)
                .orderBy([(x) => x.startDate.desc(), (x) => x.id.desc()])
                .offset(window.offset)
                .limit(window.limit)
                .all();

        return Result.map(Result.all(rows.map(toTermRow)), (mapped) =>
          pageResultOf(mapped, pageInput, counted.total, window)
        );
      }),
    readSchoolCalendar: dbResultCall("read_school_calendar", async () => {
      const terms = await db.orm.public.AcademicTerm.where((x) =>
        x.archivedAt.eq(null)
      )
        .select("endDate", "startDate")
        .all();

      return Result.map(
        Result.all(
          terms.map((termInput) =>
            decodeRowResult(calendarTermRowSchema, {
              ...termInput,
              endDate: new Date(termInput.endDate),
              startDate: new Date(termInput.startDate),
            })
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

          await tx.orm.public.Program.where((x) =>
            x.id.eq(found.id)
          ).updateFirst({
            requiredHoursDefault: input.hours,
            updatedById: toBigIntId(input.actorId),
          });

          const updatedRow = await tx.orm.public.Program.where((x) =>
            x.id.eq(found.id)
          )
            .with(programSelect)
            .first();

          const updatedResult = decodeRowResult(
            programRecordSchema,
            programRecordFor(requireRelation(updatedRow, "update_course_hours"))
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
  }) satisfies Service;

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
    operationalRowsPage: (term, kind, search, page) =>
      runOnRepository((repo) =>
        repo.operationalRowsPage(term, kind, search, page)
      ),
    listProgramAdvisers: runOnRepository((repo) => repo.listProgramAdvisers),
    listPrograms: runOnRepository((repo) => repo.listPrograms),
    listSectionCourses: (filter) =>
      runOnRepository((repo) => repo.listSectionCourses(filter)),
    listSectionCoursesPage: (filter, page) =>
      runOnRepository((repo) => repo.listSectionCoursesPage(filter, page)),
    listSections: (filter) =>
      runOnRepository((repo) => repo.listSections(filter)),
    listSectionsPage: (filter, page) =>
      runOnRepository((repo) => repo.listSectionsPage(filter, page)),
    listTermRanges: runOnRepository((repo) => repo.listTermRanges),
    listTerms: (filter) => runOnRepository((repo) => repo.listTerms(filter)),
    listTermsPage: (filter, page) =>
      runOnRepository((repo) => repo.listTermsPage(filter, page)),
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
