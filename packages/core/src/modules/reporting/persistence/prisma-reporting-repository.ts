import { randomUUID } from "node:crypto";

import type {
  PlacementStatus as DbPlacementStatus,
  Prisma,
  PrivacyRequestStatus as DbPrivacyRequestStatus,
} from "@catalyst-v2/db/generated";
import type { AuditInput } from "@core/modules/audit/audit.public";
import { adminNoticeTemplates } from "@core/modules/notifications/notifications.public";
import type {
  AdminQueueSnapshot,
  DataRequestDecisionInput,
  DataRequestInput,
  DecideDataRequestOutcome,
  ReportingNoticeEvent,
  ReportingRepository as ReportingRepositoryService,
  SubmitDataRequestOutcome,
} from "@core/modules/reporting/application/ports/reporting-repository";
import type { ReportingDatabaseReason } from "@core/modules/reporting/application/reporting-errors";
import {
  isReportingError,
  reportingConflictError,
  reportingDatabaseError,
  reportingNotFoundError,
} from "@core/modules/reporting/application/reporting-errors";
import type {
  ArchiveFilter,
  ArchiveItem,
  ArchiveRecord,
} from "@core/modules/reporting/domain/archive";
import type {
  DataRequestRow,
  DataRequestStatus,
  DataRequestType,
} from "@core/modules/reporting/domain/data-request";
import {
  dataRequestSchoolDayLimit,
  schoolDaysBetween,
} from "@core/modules/reporting/domain/data-request";
import { placementNearEndDays } from "@core/modules/reporting/domain/home";
import type {
  OjtProgramRow,
  OjtStatusTotals,
  OjtTermRow,
  PlacementStatus,
} from "@core/modules/reporting/domain/ojt-aggregate";
import { overrideActionKeys } from "@core/modules/reporting/domain/overrides";
import type { ReportFilter } from "@core/modules/reporting/domain/reports";
import { isNumericId, toBigIntId } from "@core/shared/keys";
import {
  decodeRowEffect,
  decodeRowResult,
  liftRowResult,
} from "@core/shared/persistence-row";
import type { RowDecodeError } from "@core/shared/persistence-row";
import type { DatabaseClient } from "@core/shared/transaction";
import { withActiveDatabase } from "@core/shared/transaction";
import { Effect, Predicate, Result, Schema } from "effect";

import {
  adminEmailRowSchema,
  adminTermRowSchema,
  adviserWorkloadPlacementSchema,
  accreditationCompanySchema,
  archiveAuditEventSchema,
  archivedAuditRecordSchema,
  archivedPlacementItemSchema,
  archivedPlacementRecordSchema,
  archivedSectionItemSchema,
  archivedSectionRecordSchema,
  archivedTermItemSchema,
  archivedTermRecordSchema,
  companyEngagementSchema,
  companyStatusGroupRowSchema,
  endDateRowSchema,
  idRowSchema,
  ojtPlacementSchema,
  placementStatusGroupRowSchema,
  privacyRecordSchema,
  programGroupRowSchema,
  programLabelRowSchema,
  requesterStudentRowSchema,
  studentProgressPlacementSchema,
  termPlacementRowSchema,
  termWindowRowSchema,
  updatedAtAggregateRowSchema,
} from "./reporting-row-schemas";

type Db = DatabaseClient;

interface DateRange {
  readonly gte?: Date;
  readonly lte?: Date;
}

interface TermLike {
  readonly academicYear: string;
  readonly semester: string;
}

type ReportingRepositoryContract = Parameters<
  typeof ReportingRepositoryService.of
>[0];

const decode = <A>(
  reason: ReportingDatabaseReason,
  result: Result.Result<A, RowDecodeError>
) => liftRowResult(result, (cause) => reportingDatabaseError(reason, cause));

const dbResultCall = <A>(
  reason: ReportingDatabaseReason,
  run: () => Promise<Result.Result<A, RowDecodeError>>
) =>
  Effect.gen(function* dbResultCallEffect() {
    const result = yield* Effect.tryPromise({
      catch: (cause) =>
        isReportingError(cause) ? cause : reportingDatabaseError(reason, cause),
      try: run,
    });

    return yield* decode(reason, result);
  });

const terminalPlacementStatuses = [
  "completed",
  "terminated",
  "cancelled",
] as const;

const isTerminalStatus = (status: string) =>
  status === "completed" || status === "terminated" || status === "cancelled";

const hasText = (value: string | null | undefined): value is string =>
  value !== null && value !== undefined && value.length > 0;

const isoDate = (value: Date | null | undefined) =>
  value ? value.toISOString() : null;

const isoDay = (value: Date | null | undefined) =>
  value ? value.toISOString().slice(0, 10) : null;

const isoDayOrEmpty = (value: Date | null | undefined) => isoDay(value) ?? "";

const capitalise = (value: string) =>
  value.charAt(0).toUpperCase() + value.slice(1);

const humanLabel = (value: string) =>
  capitalise(value.replaceAll("_", " ").replaceAll("-", " "));

const termLabel = (term: TermLike) => `${term.academicYear} ${term.semester}`;

const termCodeFor = (term: TermLike) => termLabel(term).toUpperCase();

const startOfDay = (value: string | null | undefined) =>
  hasText(value) ? new Date(`${value}T00:00:00.000Z`) : undefined;

const endOfDay = (value: string | null | undefined) =>
  hasText(value) ? new Date(`${value}T23:59:59.999Z`) : undefined;

const dateRange = (
  from: string | null | undefined,
  to: string | null | undefined
) => {
  const gte = startOfDay(from);
  const lte = endOfDay(to);

  if (gte !== undefined) {
    return lte === undefined ? { gte } : { gte, lte };
  }

  return lte === undefined ? undefined : { lte };
};

const inRange = (value: Date | null, range: DateRange | undefined) => {
  if (range === undefined) {
    return true;
  }

  if (value === null) {
    return false;
  }

  if (range.gte !== undefined && value < range.gte) {
    return false;
  }

  if (range.lte !== undefined && value > range.lte) {
    return false;
  }

  return true;
};

const maxIso = (values: readonly (Date | null)[]) => {
  let latest: Date | null = null;

  for (const value of values) {
    if (value !== null && (latest === null || value > latest)) {
      latest = value;
    }
  }

  return isoDate(latest);
};

const archivedWhere = (range: DateRange | undefined) => {
  const filter: Prisma.DateTimeNullableFilter = { not: null };

  if (range?.gte !== undefined) {
    filter.gte = range.gte;
  }

  if (range?.lte !== undefined) {
    filter.lte = range.lte;
  }

  return filter;
};

const resolveProgramId = async (db: Db, value: string | null | undefined) => {
  if (!hasText(value)) {
    return Result.succeed<bigint | null>(null);
  }

  if (isNumericId(value)) {
    return Result.succeed<bigint | null>(BigInt(value));
  }

  const program = await db.program.findFirst({
    select: { id: true },
    where: { slug: value },
  });

  return program === null
    ? Result.succeed<bigint | null>(-1n)
    : Result.map(decodeRowResult(idRowSchema, program), (row) => row.id);
};

const resolveCompanyId = async (db: Db, value: string | null | undefined) => {
  if (!hasText(value)) {
    return Result.succeed<bigint | null>(null);
  }

  if (isNumericId(value)) {
    return Result.succeed<bigint | null>(BigInt(value));
  }

  const company = await db.company.findFirst({
    select: { id: true },
    where: { slug: value },
  });

  return company === null
    ? Result.succeed<bigint | null>(-1n)
    : Result.map(decodeRowResult(idRowSchema, company), (row) => row.id);
};

const resolveTermId = async (db: Db, value: string | null | undefined) => {
  if (!hasText(value)) {
    return Result.succeed<bigint | null>(null);
  }

  if (isNumericId(value)) {
    return Result.succeed<bigint | null>(BigInt(value));
  }

  const term = await db.academicTerm.findFirst({
    select: { id: true },
    where: { slug: value },
  });

  return term === null
    ? Result.succeed<bigint | null>(-1n)
    : Result.map(decodeRowResult(idRowSchema, term), (row) => row.id);
};

const resolveSectionId = async (db: Db, value: string | null | undefined) => {
  if (!hasText(value)) {
    return Result.succeed<bigint | null>(null);
  }

  if (isNumericId(value)) {
    return Result.succeed<bigint | null>(BigInt(value));
  }

  const section = await db.section.findFirst({
    select: { id: true },
    where: { slug: value },
  });

  return section === null
    ? Result.succeed<bigint | null>(-1n)
    : Result.map(decodeRowResult(idRowSchema, section), (row) => row.id);
};

const resolveUserId = async (db: Db, value: string | null | undefined) => {
  if (!hasText(value)) {
    return Result.succeed<bigint | null>(null);
  }

  const numeric = toBigIntId(value);

  if (numeric !== null) {
    return Result.succeed<bigint | null>(numeric);
  }

  const user = await db.user.findFirst({
    select: { id: true },
    where: { slug: value },
  });

  return user === null
    ? Result.succeed<bigint | null>(-1n)
    : Result.map(decodeRowResult(idRowSchema, user), (row) => row.id);
};

const activeTermId = async (db: Db) => {
  const term = await db.academicTerm.findFirst({
    select: { id: true },
    where: { status: "active" },
  });

  return term === null
    ? Result.succeed<bigint | null>(null)
    : Result.map(decodeRowResult(idRowSchema, term), (row) => row.id);
};

const termIdFor = async (
  db: Db,
  filter: { allTerms?: boolean; termId?: string | null }
) => {
  if (filter.allTerms === true) {
    return Result.succeed<bigint | null>(null);
  }

  if (hasText(filter.termId)) {
    return await resolveTermId(db, filter.termId);
  }

  return await activeTermId(db);
};

const withTerm = (where: Prisma.PlacementWhereInput, termId: bigint | null) => {
  if (termId !== null) {
    where.enrollment = { is: { termId } };
  }

  return where;
};

const withProgram = (
  where: Prisma.PlacementWhereInput,
  programId: bigint | null
) => {
  if (programId !== null) {
    where.programId = programId;
  }

  return where;
};

const termWindowFor = async (db: Db, termId: bigint | null) => {
  if (termId === null || termId === -1n) {
    return Result.succeed(null);
  }

  const term = await db.academicTerm.findUnique({
    select: { endDate: true, startDate: true },
    where: { id: termId },
  });

  if (term === null) {
    return Result.succeed(null);
  }

  return Result.map(decodeRowResult(termWindowRowSchema, term), (decoded) => ({
    endsAt: decoded.endDate,
    startsAt: decoded.startDate,
  }));
};

const overrideWhere = (window: { endsAt: Date; startsAt: Date } | null) => {
  const where: Prisma.AuditLogWhereInput = {
    action: { in: [...overrideActionKeys] },
  };

  if (window !== null) {
    where.createdAt = { gte: window.startsAt, lte: window.endsAt };
  }

  return where;
};

const accreditationStatusFor = (status: string) => {
  if (status === "verified") {
    return "approved";
  }

  if (status === "rejected") {
    return "rejected";
  }

  if (status === "suspended") {
    return "suspended";
  }

  if (status === "pending_verification" || status === "draft") {
    return "pending";
  }

  return status;
};

const emptyTotals = () => ({
  active: 0,
  completed: 0,
  ended: 0,
  placements: 0,
  recordedMinutes: 0,
});

const addToTotals = (
  totals: OjtStatusTotals,
  status: string,
  recordedMinutes: number
) => {
  totals.placements += 1;
  totals.recordedMinutes += recordedMinutes;

  if (status === "completed") {
    totals.completed += 1;
  } else if (status === "terminated" || status === "cancelled") {
    totals.ended += 1;
  } else {
    totals.active += 1;
  }
};

const dbPlacementStatusesFor: (
  status: PlacementStatus | null
) => DbPlacementStatus[] | null = (status) => {
  if (status === "completed") {
    return ["completed"];
  }

  if (status === "ended") {
    return ["terminated", "cancelled"];
  }

  if (status === "active") {
    return [
      "active",
      "pending_deployment",
      "inactive",
      "pending_requirements",
      "pending_completion_review",
    ];
  }

  return null;
};

interface OjtPlacementLike {
  readonly enrollment: {
    readonly term: TermLike & { readonly slug: string };
  } | null;
  readonly program: {
    readonly abbreviation: string;
    readonly requiredHoursDefault: number;
    readonly slug: string;
  };
  readonly status: string;
  readonly timeRecords: readonly { readonly renderedMinutes: number | null }[];
}

const accumulateOjt = (placements: readonly OjtPlacementLike[]) => {
  const totals = emptyTotals();
  const programs = new Map<string, OjtProgramRow>();
  const terms = new Map<string, OjtTermRow>();

  for (const row of placements) {
    const minutes = row.timeRecords.reduce(
      (sum, record) => sum + (record.renderedMinutes ?? 0),
      0
    );

    addToTotals(totals, row.status, minutes);

    const program =
      programs.get(row.program.slug) ??
      ({
        ...emptyTotals(),
        programCode: row.program.abbreviation,
        programId: row.program.slug,
        targetMinutes: row.program.requiredHoursDefault * 60,
      } satisfies OjtProgramRow);

    addToTotals(program, row.status, minutes);
    programs.set(row.program.slug, program);

    const termRow = row.enrollment?.term;

    if (termRow) {
      const term =
        terms.get(termRow.slug) ??
        ({
          ...emptyTotals(),
          termCode: termCodeFor(termRow),
          termId: termRow.slug,
        } satisfies OjtTermRow);

      addToTotals(term, row.status, minutes);
      terms.set(termRow.slug, term);
    }
  }

  return {
    byProgram: [...programs.values()].toSorted((left, right) =>
      left.programCode.localeCompare(right.programCode)
    ),
    byTerm: [...terms.values()].toSorted((left, right) =>
      left.termCode.localeCompare(right.termCode)
    ),
    totals,
  };
};

const readOjtAggregateData = async (
  db: Db,
  filter: {
    programId: string | null;
    status: PlacementStatus | null;
    termId: string | null;
  }
) => {
  const resolved = Result.all({
    programId: await resolveProgramId(db, filter.programId),
    termId: await resolveTermId(db, filter.termId),
  });

  if (Result.isFailure(resolved)) {
    return Result.fail(resolved.failure);
  }

  const { programId, termId } = resolved.success;
  const where: Prisma.PlacementWhereInput = {};
  withProgram(where, programId);
  withTerm(where, termId);

  const statuses = dbPlacementStatusesFor(filter.status);

  if (statuses !== null) {
    where.status = { in: [...statuses] };
  }

  const placementRows = await db.placement.findMany({
    select: {
      enrollment: {
        select: {
          term: {
            select: { academicYear: true, semester: true, slug: true },
          },
        },
      },
      program: {
        select: {
          abbreviation: true,
          requiredHoursDefault: true,
          slug: true,
        },
      },
      status: true,
      timeRecords: {
        select: { renderedMinutes: true },
        where: { status: "approved" },
      },
    },
    where,
  });

  const placements = Result.all(
    placementRows.map((row) => decodeRowResult(ojtPlacementSchema, row))
  );

  return placements.pipe(Result.map(accumulateOjt));
};

const completionDbStatusesFor: (
  status: string | null | undefined
) => DbPlacementStatus[] | null = (status) => {
  if (status === "completed") {
    return ["completed"];
  }

  if (status === "pending") {
    return [
      "pending_completion_review",
      "pending_requirements",
      "pending_deployment",
    ];
  }

  if (status === "employer_confirmed") {
    return ["active"];
  }

  return null;
};

const studentProgressWhere = async (
  db: Db,
  filter: ReportFilter,
  termId: bigint | null,
  range: DateRange | undefined
) => {
  const resolved = Result.all({
    companyId: await resolveCompanyId(db, filter.companyId),
    programId: await resolveProgramId(db, filter.programId),
    sectionId: await resolveSectionId(db, filter.sectionCourseId),
  });

  if (Result.isFailure(resolved)) {
    return Result.fail(resolved.failure);
  }

  const { companyId, programId, sectionId } = resolved.success;
  const where: Prisma.PlacementWhereInput = {};
  withTerm(where, termId);
  withProgram(where, programId);

  if (companyId !== null) {
    where.companyId = companyId;
  }

  if (sectionId !== null) {
    where.sectionId = sectionId;
  }

  const statuses = completionDbStatusesFor(filter.status);

  if (statuses !== null) {
    where.status = { in: [...statuses] };
  }

  if (range !== undefined) {
    where.officialCompletionDate = range;
  }

  return Result.succeed(where);
};

interface StudentProgressPlacementLike {
  readonly company: { readonly registeredName: string };
  readonly confirmedAt: Date;
  readonly documentSubmissions: readonly { readonly status: string }[];
  readonly endedAt: Date | null;
  readonly officialCompletionDate: Date | null;
  readonly officialStartDate: Date | null;
  readonly program: { readonly abbreviation: string };
  readonly requiredHoursSnapshot: number;
  readonly section: { readonly generatedName: string } | null;
  readonly status: string;
  readonly student: {
    readonly name: string;
    readonly studentProfile: { readonly studentId: string } | null;
  };
  readonly timeRecords: readonly { readonly renderedMinutes: number | null }[];
}

const toStudentProgressRow = (placement: StudentProgressPlacementLike) => {
  const rendered = placement.timeRecords.reduce(
    (sum, record) => sum + (record.renderedMinutes ?? 0),
    0
  );

  const approvedHours = Math.round(rendered / 60);

  const hasApprovedDocument = placement.documentSubmissions.some(
    (submission) => submission.status === "approved"
  );

  const evaluationSummary =
    hasApprovedDocument || placement.status === "completed"
      ? "Submitted"
      : "Pending";

  return {
    approvedHours,
    company: placement.company.registeredName,
    completionStatus:
      placement.status === "completed" ? "completed" : "pending",
    courseHours: placement.requiredHoursSnapshot,
    endsAt:
      isoDate(placement.officialCompletionDate) ??
      isoDate(placement.endedAt) ??
      "",
    evaluationSummary,
    program: placement.program.abbreviation.toUpperCase(),
    remainingHours: Math.max(
      placement.requiredHoursSnapshot - approvedHours,
      0
    ),
    sectionCourse: placement.section?.generatedName ?? "",
    startsAt:
      isoDate(placement.officialStartDate) ??
      isoDate(placement.confirmedAt) ??
      "",
    studentId: placement.student.studentProfile?.studentId ?? "",
    studentName: placement.student.name,
  };
};

const listStudentProgressData = async (db: Db, filter: ReportFilter) => {
  const termIdResult = await termIdFor(db, filter);

  if (Result.isFailure(termIdResult)) {
    return Result.fail(termIdResult.failure);
  }

  const termId = termIdResult.success;
  const range = dateRange(filter.from, filter.to);
  const whereResult = await studentProgressWhere(db, filter, termId, range);

  if (Result.isFailure(whereResult)) {
    return Result.fail(whereResult.failure);
  }

  const where = whereResult.success;

  const placements = await db.placement.findMany({
    include: {
      company: { select: { registeredName: true } },
      documentSubmissions: { select: { status: true } },
      enrollment: {
        select: {
          term: { select: { academicYear: true, semester: true } },
        },
      },
      program: { select: { abbreviation: true } },
      section: { select: { generatedName: true } },
      student: {
        select: {
          name: true,
          studentProfile: { select: { studentId: true } },
        },
      },
      timeRecords: {
        select: { renderedMinutes: true },
        where: { status: "approved" },
      },
    },
    orderBy: { confirmedAt: "desc" },
    where,
  });

  const rows = Result.map(
    Result.all(
      placements.map((row) =>
        decodeRowResult(studentProgressPlacementSchema, row)
      )
    ),
    (decoded) => decoded.map(toStudentProgressRow)
  );

  return rows.pipe(
    Result.map((progressRows) => ({
      rowCount: progressRows.length,
      rows: progressRows,
      updatedAt: maxIso(placements.map((placement) => placement.updatedAt)),
    }))
  );
};

const listCompanyEngagementData = async (db: Db, filter: ReportFilter) => {
  const resolved = Result.all({
    companyId: await resolveCompanyId(db, filter.companyId),
    programId: await resolveProgramId(db, filter.programId),
    termId: await termIdFor(db, filter),
  });

  if (Result.isFailure(resolved)) {
    return Result.fail(resolved.failure);
  }

  const { companyId, programId, termId } = resolved.success;

  const placementWhere: Prisma.PlacementWhereInput = {};
  withProgram(placementWhere, programId);
  withTerm(placementWhere, termId);

  const postingWhere: Prisma.PostingWhereInput = {};

  if (programId !== null) {
    postingWhere.postingPrograms = { some: { programId } };
  }

  const where: Prisma.CompanyWhereInput = {};

  if (companyId !== null) {
    where.id = companyId;
  }

  const companies = await db.company.findMany({
    include: {
      placements: { select: { status: true }, where: placementWhere },
      postings: {
        select: {
          applications: { select: { offers: { select: { id: true } } } },
          status: true,
        },
        where: postingWhere,
      },
    },
    orderBy: { registeredName: "asc" },
    where,
  });

  const rows = Result.map(
    Result.all(
      companies.map((row) => decodeRowResult(companyEngagementSchema, row))
    ),
    (decoded) =>
      decoded
        .map((company) => {
          const applications = company.postings.flatMap(
            (posting) => posting.applications
          );

          return {
            accreditationStatus: accreditationStatusFor(company.status),
            activePostings: company.postings.filter(
              (posting) => posting.status === "published"
            ).length,
            applications: applications.length,
            company: company.registeredName,
            completedStudents: company.placements.filter(
              (placement) => placement.status === "completed"
            ).length,
            moaEndsAt: null,
            offers: applications.flatMap((application) => application.offers)
              .length,
            placements: company.placements.length,
          };
        })
        .filter(
          (row) =>
            !hasText(filter.status) || row.accreditationStatus === filter.status
        )
  );

  return rows.pipe(
    Result.map((engagementRows) => ({
      rowCount: engagementRows.length,
      rows: engagementRows,
      updatedAt: maxIso(companies.map((company) => company.updatedAt)),
    }))
  );
};

interface AdviserGroup {
  adviser: string;
  completedPlacements: number;
  oldestPendingReportMs: number | null;
  pendingEvaluations: number;
  pendingReports: number;
  sectionCourse: string;
  students: number;
}

interface AdviserPlacementLike {
  readonly adviser: { readonly id: bigint; readonly name: string } | null;
  readonly documentSubmissions: readonly { readonly status: string }[];
  readonly section: {
    readonly generatedName: string;
    readonly id: bigint;
  } | null;
  readonly status: string;
  readonly weeklyReports: readonly {
    readonly status: string;
    readonly weekEndDate: Date;
  }[];
}

const adviserPlacementWhere = async (
  db: Db,
  filter: ReportFilter,
  termId: bigint | null
) => {
  const resolved = Result.all({
    adviserId: await resolveUserId(db, filter.adviserId),
    programId: await resolveProgramId(db, filter.programId),
    sectionId: await resolveSectionId(db, filter.sectionCourseId),
  });

  if (Result.isFailure(resolved)) {
    return Result.fail(resolved.failure);
  }

  const { adviserId, programId, sectionId } = resolved.success;
  const where: Prisma.PlacementWhereInput = {};
  withTerm(where, termId);
  withProgram(where, programId);

  if (adviserId !== null) {
    where.adviserId = adviserId;
  }

  if (sectionId !== null) {
    where.sectionId = sectionId;
  }

  return Result.succeed(where);
};

const addAdviserPlacement = (
  groups: Map<string, AdviserGroup>,
  placement: AdviserPlacementLike
) => {
  const adviserKey = placement.adviser ? String(placement.adviser.id) : "none";
  const sectionKey = placement.section ? String(placement.section.id) : "none";
  const key = `${adviserKey}|${sectionKey}`;

  const group =
    groups.get(key) ??
    ({
      adviser: placement.adviser?.name ?? "Unknown adviser",
      completedPlacements: 0,
      oldestPendingReportMs: null,
      pendingEvaluations: 0,
      pendingReports: 0,
      sectionCourse: placement.section?.generatedName ?? "",
      students: 0,
    } satisfies AdviserGroup);

  group.students += 1;

  if (placement.status === "completed") {
    group.completedPlacements += 1;
  }

  group.pendingEvaluations += placement.documentSubmissions.filter(
    (submission) => submission.status !== "approved"
  ).length;

  for (const report of placement.weeklyReports) {
    if (report.status !== "submitted") {
      continue;
    }

    group.pendingReports += 1;
    const time = report.weekEndDate.getTime();

    if (
      group.oldestPendingReportMs === null ||
      time < group.oldestPendingReportMs
    ) {
      group.oldestPendingReportMs = time;
    }
  }

  groups.set(key, group);
};

const toAdviserWorkloadRow = (group: AdviserGroup) => ({
  adviser: group.adviser,
  completedPlacements: group.completedPlacements,
  oldestPendingReport:
    group.oldestPendingReportMs === null
      ? null
      : new Date(group.oldestPendingReportMs).toISOString(),
  pendingEvaluations: group.pendingEvaluations,
  pendingReports: group.pendingReports,
  sectionCourse: group.sectionCourse,
  students: group.students,
});

const listAdviserWorkloadData = async (db: Db, filter: ReportFilter) => {
  const termIdResult = await termIdFor(db, filter);

  if (Result.isFailure(termIdResult)) {
    return Result.fail(termIdResult.failure);
  }

  const termId = termIdResult.success;
  const whereResult = await adviserPlacementWhere(db, filter, termId);

  if (Result.isFailure(whereResult)) {
    return Result.fail(whereResult.failure);
  }

  const where = whereResult.success;

  const placements = await db.placement.findMany({
    select: {
      adviser: { select: { id: true, name: true } },
      documentSubmissions: { select: { status: true } },
      section: { select: { generatedName: true, id: true } },
      status: true,
      updatedAt: true,
      weeklyReports: { select: { status: true, weekEndDate: true } },
    },
    where,
  });

  const decoded = Result.all(
    placements.map((row) =>
      decodeRowResult(adviserWorkloadPlacementSchema, row)
    )
  );

  if (Result.isFailure(decoded)) {
    return Result.fail(decoded.failure);
  }

  const groups = new Map<string, AdviserGroup>();

  for (const placement of decoded.success) {
    addAdviserPlacement(groups, placement);
  }

  const rows = [...groups.values()].map(toAdviserWorkloadRow);

  return Result.succeed({
    rowCount: rows.length,
    rows,
    updatedAt: maxIso(placements.map((placement) => placement.updatedAt)),
  });
};

interface AccreditationCompanyLike {
  readonly companyRepresentatives: readonly { readonly fullName: string }[];
  readonly employerUser: { readonly name: string } | null;
  readonly placements: readonly {
    readonly enrollment: {
      readonly term: TermLike & { readonly slug: string };
    } | null;
    readonly program: {
      readonly abbreviation: string;
      readonly id: bigint;
      readonly slug: string;
    };
  }[];
  readonly postings: readonly {
    readonly postingPrograms: readonly { readonly programId: bigint }[];
  }[];
  readonly registeredName: string;
  readonly status: string;
  readonly verifiedAt: Date | null;
}

interface AccreditationRow {
  accreditationEndsAt: string | null;
  company_manager: string;
  caseStatus: string;
  company: string;
  moaEndsAt: string | null;
  postingCount: number;
  program: string;
  term: string;
}

const accreditationCombosFor = (company: AccreditationCompanyLike) => {
  const combos = new Map<
    string,
    { program: string; programId: bigint | null; term: string }
  >();

  for (const placement of company.placements) {
    const termRow = placement.enrollment?.term;
    const key = `${placement.program.slug}|${termRow?.slug ?? ""}`;
    combos.set(key, {
      program: placement.program.abbreviation.toUpperCase(),
      programId: placement.program.id,
      term: termRow ? termCodeFor(termRow) : "",
    });
  }

  if (combos.size === 0) {
    combos.set("|", { program: "", programId: null, term: "" });
  }

  return combos;
};

const postingCountFor = (
  company: AccreditationCompanyLike,
  programId: bigint | null
) => {
  if (programId === null) {
    return company.postings.length;
  }

  return company.postings.filter((posting) =>
    posting.postingPrograms.some((entry) => entry.programId === programId)
  ).length;
};

const accreditationRowsFor = (
  companies: readonly AccreditationCompanyLike[]
) => {
  const rows: AccreditationRow[] = [];

  for (const company of companies) {
    const managerName =
      company.employerUser?.name ??
      company.companyRepresentatives[0]?.fullName ??
      "Unassigned";

    const caseStatus = accreditationStatusFor(company.status);

    for (const combo of accreditationCombosFor(company).values()) {
      rows.push({
        accreditationEndsAt: isoDay(company.verifiedAt),
        company_manager: managerName,
        caseStatus,
        company: company.registeredName,
        moaEndsAt: null,
        postingCount: postingCountFor(company, combo.programId),
        program: combo.program,
        term: combo.term,
      });
    }
  }

  return rows;
};

const accreditationWhereFor = async (
  db: Db,
  filter: ReportFilter,
  termId: bigint | null
) => {
  const resolved = Result.all({
    companyId: await resolveCompanyId(db, filter.companyId),
    companyManagerId: await resolveUserId(db, filter.company_managerId),
    programId: await resolveProgramId(db, filter.programId),
  });

  if (Result.isFailure(resolved)) {
    return Result.fail(resolved.failure);
  }

  const { companyId, companyManagerId, programId } = resolved.success;
  const placementWhere: Prisma.PlacementWhereInput = {};
  withTerm(placementWhere, termId);
  withProgram(placementWhere, programId);

  const where: Prisma.CompanyWhereInput = {};

  if (companyId !== null) {
    where.id = companyId;
  }

  if (companyManagerId !== null) {
    where.employerUserId = companyManagerId;
  }

  return Result.succeed({ placementWhere, where });
};

const listAccreditationData = async (db: Db, filter: ReportFilter) => {
  const termIdResult = await termIdFor(db, filter);

  if (Result.isFailure(termIdResult)) {
    return Result.fail(termIdResult.failure);
  }

  const whereResult = await accreditationWhereFor(
    db,
    filter,
    termIdResult.success
  );

  if (Result.isFailure(whereResult)) {
    return Result.fail(whereResult.failure);
  }

  const { placementWhere, where } = whereResult.success;

  const companies = await db.company.findMany({
    include: {
      companyRepresentatives: {
        select: { fullName: true },
        take: 1,
        where: { status: "active" },
      },
      employerUser: { select: { name: true } },
      placements: {
        select: {
          enrollment: {
            select: {
              term: {
                select: { academicYear: true, semester: true, slug: true },
              },
            },
          },
          program: { select: { abbreviation: true, id: true, slug: true } },
        },
        where: placementWhere,
      },
      postings: {
        select: { postingPrograms: { select: { programId: true } } },
      },
    },
    orderBy: { registeredName: "asc" },
    where,
  });

  const decoded = Result.all(
    companies.map((row) => decodeRowResult(accreditationCompanySchema, row))
  );

  if (Result.isFailure(decoded)) {
    return Result.fail(decoded.failure);
  }

  const rows = accreditationRowsFor(decoded.success);

  const filtered = hasText(filter.status)
    ? rows.filter((row) => row.caseStatus === filter.status)
    : rows;

  return Result.succeed({
    rowCount: filtered.length,
    rows: filtered,
    updatedAt: maxIso(companies.map((company) => company.updatedAt)),
  });
};

interface AdminGlobalParts {
  readonly byCompanyStatus: readonly {
    readonly _count: { readonly _all: number };
    readonly status: string;
  }[];
  readonly byPlacementStatus: readonly {
    readonly _count: { readonly _all: number };
    readonly status: string;
  }[];
  readonly byProgram: readonly {
    readonly _count: { readonly _all: number };
    readonly programId: bigint;
  }[];
  readonly byTerm: { label: string; value: number }[];
  readonly openOverrides: number;
  readonly updatedAt: string | null;
}

const countByTerm = (
  rows: readonly {
    readonly enrollment: { readonly term: TermLike } | null;
  }[]
) => {
  const counts = new Map<string, number>();

  for (const row of rows) {
    const termRow = row.enrollment?.term;

    if (termRow) {
      const label = termCodeFor(termRow);
      counts.set(label, (counts.get(label) ?? 0) + 1);
    }
  }

  return [...counts.entries()].map(([label, value]) => ({ label, value }));
};

const fetchAdminGlobalParts = async (
  db: Db,
  placementWhere: Prisma.PlacementWhereInput,
  termId: bigint | null
) => {
  const [
    byProgram,
    byCompanyStatus,
    byPlacementStatus,
    termPlacements,
    updated,
  ] = await Promise.all([
    db.placement.groupBy({
      _count: { _all: true },
      by: ["programId"],
      where: placementWhere,
    }),
    db.company.groupBy({ _count: { _all: true }, by: ["status"] }),
    db.placement.groupBy({
      _count: { _all: true },
      by: ["status"],
      where: placementWhere,
    }),
    db.placement.findMany({
      select: {
        enrollment: {
          select: {
            term: { select: { academicYear: true, semester: true } },
          },
        },
      },
      where: placementWhere,
    }),
    db.placement.aggregate({
      _max: { updatedAt: true },
      where: placementWhere,
    }),
  ]);

  const windowResult = await termWindowFor(db, termId);

  if (Result.isFailure(windowResult)) {
    return Result.fail(windowResult.failure);
  }

  const openOverrides = await db.auditLog.count({
    where: overrideWhere(windowResult.success),
  });

  const decoded = Result.all({
    byCompanyStatus: Result.all(
      byCompanyStatus.map((row) =>
        decodeRowResult(companyStatusGroupRowSchema, row)
      )
    ),
    byPlacementStatus: Result.all(
      byPlacementStatus.map((row) =>
        decodeRowResult(placementStatusGroupRowSchema, row)
      )
    ),
    byProgram: Result.all(
      byProgram.map((row) => decodeRowResult(programGroupRowSchema, row))
    ),
    termPlacements: Result.all(
      termPlacements.map((row) => decodeRowResult(termPlacementRowSchema, row))
    ),
    updated: decodeRowResult(updatedAtAggregateRowSchema, updated),
  });

  if (Result.isFailure(decoded)) {
    return Result.fail(decoded.failure);
  }

  const {
    byCompanyStatus: decodedByCompanyStatus,
    byPlacementStatus: decodedByPlacementStatus,
    byProgram: decodedByProgram,
    termPlacements: decodedTermPlacements,
    updated: decodedUpdated,
  } = decoded.success;

  return Result.succeed({
    byCompanyStatus: decodedByCompanyStatus,
    byPlacementStatus: decodedByPlacementStatus,
    byProgram: decodedByProgram.map((row) => ({
      _count: row._count,
      programId: row.programId,
    })),
    byTerm: countByTerm(decodedTermPlacements),
    openOverrides,
    updatedAt: isoDate(decodedUpdated._max.updatedAt),
  } satisfies AdminGlobalParts);
};

const toAdminGlobalReport = (
  parts: AdminGlobalParts,
  programLabels: ReadonlyMap<bigint, string>
) => {
  const total = parts.byPlacementStatus.reduce(
    (sum, row) => sum + row._count._all,
    0
  );

  const completed =
    parts.byPlacementStatus.find((row) => row.status === "completed")?._count
      ._all ?? 0;

  return {
    byCompanyStatus: parts.byCompanyStatus.map((row) => ({
      label: humanLabel(row.status),
      value: row._count._all,
    })),
    byPlacementStatus: parts.byPlacementStatus.map((row) => ({
      label: humanLabel(row.status),
      value: row._count._all,
    })),
    byProgram: parts.byProgram.map((row) => ({
      label: programLabels.get(row.programId) ?? "Unknown",
      value: row._count._all,
    })),
    byTerm: parts.byTerm,
    completionRate: total === 0 ? 0 : Math.round((completed / total) * 100),
    openOverrides: parts.openOverrides,
    updatedAt: parts.updatedAt,
  };
};

const readAdminGlobalData = async (db: Db, filter: ReportFilter) => {
  const resolved = Result.all({
    programId: await resolveProgramId(db, filter.programId),
    termId: await termIdFor(db, filter),
  });

  if (Result.isFailure(resolved)) {
    return Result.fail(resolved.failure);
  }

  const { programId, termId } = resolved.success;
  const placementWhere: Prisma.PlacementWhereInput = {};
  withProgram(placementWhere, programId);
  withTerm(placementWhere, termId);
  const partsResult = await fetchAdminGlobalParts(db, placementWhere, termId);

  if (Result.isFailure(partsResult)) {
    return Result.fail(partsResult.failure);
  }

  const parts = partsResult.success;

  const programs = await db.program.findMany({
    select: { abbreviation: true, id: true },
    where: { id: { in: parts.byProgram.map((row) => row.programId) } },
  });

  const labels = Result.all(
    programs.map((program) => decodeRowResult(programLabelRowSchema, program))
  );

  if (Result.isFailure(labels)) {
    return Result.fail(labels.failure);
  }

  const programLabels = new Map(
    labels.success.map((program) => [
      program.id,
      program.abbreviation.toUpperCase(),
    ])
  );

  return Result.succeed(toAdminGlobalReport(parts, programLabels));
};

const toAdminTerm = (termInput: {
  academicYear: string;
  endDate: Date;
  semester: string;
  slug: string;
  startDate: Date;
  status: string;
}) =>
  Result.map(decodeRowResult(adminTermRowSchema, termInput), (term) => ({
    code: termCodeFor(term),
    endsAt: term.endDate.toISOString(),
    id: term.slug,
    name: termLabel(term),
    startsAt: term.startDate.toISOString(),
    state: term.status,
  }));

const readAdminQueueData = async (db: Db, input: { now: Date }) => {
  const termRow = await db.academicTerm.findFirst({
    select: {
      academicYear: true,
      endDate: true,
      semester: true,
      slug: true,
      startDate: true,
      status: true,
    },
    where: { status: "active" },
  });

  const near = new Date(input.now);
  near.setUTCDate(near.getUTCDate() + placementNearEndDays);

  const window = termRow
    ? { endsAt: termRow.endDate, startsAt: termRow.startDate }
    : null;

  const [
    pendingCompanies,
    dataRequests,
    placementsNearEnd,
    openOverrides,
    failedNotices,
  ] = await Promise.all([
    db.company.count({ where: { status: "pending_verification" } }),
    db.privacyRequest.count({
      where: { status: { in: ["pending", "under_review"] } },
    }),
    db.placement.count({
      where: {
        officialCompletionDate: { gte: input.now, lte: near },
        status: { in: ["active", "pending_deployment"] },
      },
    }),
    db.auditLog.count({ where: overrideWhere(window) }),
    db.job.count({ where: { status: "failed" } }),
  ]);

  const counts = {
    dataRequests,
    failedNotices,
    openOverrides,
    pendingCompanies,
    placementsNearEnd,
    verificationCases: 0,
  };

  const result: Result.Result<AdminQueueSnapshot, RowDecodeError> =
    termRow === null
      ? Result.succeed({ counts, term: null })
      : Result.map(toAdminTerm(termRow), (adminTerm) => ({
          counts,
          term: adminTerm,
        }));

  return result;
};

const archivePlacementsData = async (
  db: Db,
  input: { before: Date; now: Date }
) => {
  const placements = await db.placement.count({
    where: {
      OR: [
        { completedAt: { lte: input.before } },
        { endedAt: { lte: input.before } },
        { officialCompletionDate: { lte: input.before } },
      ],
      status: { in: [...terminalPlacementStatuses] },
    },
  });

  return { documents: 0, placements };
};

const privacyTypeFor = (type: DataRequestType) => {
  if (type === "access") {
    return "access";
  }

  if (type === "correction") {
    return "correction";
  }

  if (type === "deletion" || type === "blocking") {
    return "erasure_blocking";
  }

  if (type === "objection") {
    return "objection";
  }

  if (type === "portability") {
    return "portability";
  }

  return "consent_withdrawal";
};

const domainTypeFor = (type: string) => {
  if (type === "correction") {
    return "correction";
  }

  if (type === "objection") {
    return "objection";
  }

  if (type === "erasure_blocking") {
    return "deletion";
  }

  if (type === "portability") {
    return "portability";
  }

  if (type === "consent_withdrawal") {
    return "complaint";
  }

  return "access";
};

const domainStatusFor = (status: string) => {
  if (status === "approved" || status === "fulfilled") {
    return "approved";
  }

  if (status === "rejected") {
    return "rejected";
  }

  return "submitted";
};

const dbStatusesFor: (
  status: DataRequestStatus | null | undefined
) => DbPrivacyRequestStatus[] | null = (status) => {
  if (status === "approved") {
    return ["approved", "fulfilled"];
  }

  if (status === "rejected") {
    return ["rejected"];
  }

  if (status === "submitted") {
    return ["pending", "under_review"];
  }

  return null;
};

const privacySelect = {
  createdAt: true,
  decidedAt: true,
  decisionReason: true,
  description: true,
  handler: { select: { name: true } },
  id: true,
  requestType: true,
  requester: {
    select: {
      name: true,
      studentProfile: { select: { studentId: true } },
    },
  },
  requesterId: true,
  slug: true,
  status: true,
} as const;

type PrivacyRecord = Prisma.PrivacyRequestGetPayload<{
  select: typeof privacySelect;
}>;

const toDataRequestRow = (
  requestInput: PrivacyRecord,
  now: Date,
  actionTaken: string | null = null
) =>
  Result.map(decodeRowResult(privacyRecordSchema, requestInput), (request) => {
    const age = schoolDaysBetween(request.createdAt, request.decidedAt ?? now);

    const status = domainStatusFor(request.status);

    return {
      actionTaken,
      ageSchoolDays: age,
      createdAt: request.createdAt.toISOString(),
      decidedAt: isoDate(request.decidedAt),
      decidedByName: request.handler?.name ?? null,
      decision: request.decisionReason,
      details: request.description,
      id: request.slug,
      overdue: status === "submitted" && age > dataRequestSchoolDayLimit,
      profileId: String(request.requesterId),
      status,
      studentId: request.requester.studentProfile?.studentId ?? null,
      studentName: request.requester.name,
      type: domainTypeFor(request.requestType),
    } satisfies DataRequestRow;
  });

const listDataRequestsData = async (
  db: Db,
  input: { now: Date; status?: DataRequestStatus | null }
) => {
  const where: Prisma.PrivacyRequestWhereInput = {};
  const statuses = dbStatusesFor(input.status);

  if (statuses !== null) {
    where.status = { in: [...statuses] };
  }

  const requests = await db.privacyRequest.findMany({
    orderBy: { createdAt: "asc" },
    select: privacySelect,
    where,
  });

  return Result.all(
    requests.map((request) => toDataRequestRow(request, input.now))
  );
};

const listDataRequestsForActorData = async (
  db: Db,
  input: { actorId: string; now: Date }
) => {
  const requesterId = toBigIntId(input.actorId);

  if (requesterId === null) {
    return Result.succeed([] satisfies DataRequestRow[]);
  }

  const requests = await db.privacyRequest.findMany({
    orderBy: { createdAt: "desc" },
    select: privacySelect,
    where: { requesterId },
  });

  return Result.all(
    requests.map((request) => toDataRequestRow(request, input.now))
  );
};

const submitDataRequestData = async (db: Db, input: DataRequestInput) => {
  const requesterId = toBigIntId(input.actorId);

  if (requesterId === null) {
    throw reportingNotFoundError("student_record_not_found");
  }

  const requester = await db.user.findUnique({
    select: { studentProfile: { select: { studentId: true } } },
    where: { id: requesterId },
  });

  if (requester === null) {
    throw reportingNotFoundError("student_record_not_found");
  }

  const decodedRequester = decodeRowResult(
    requesterStudentRowSchema,
    requester
  );

  if (Result.isFailure(decodedRequester)) {
    return Result.fail(decodedRequester.failure);
  }

  const requestRow = await db.privacyRequest.create({
    data: {
      description: input.details,
      requestType: privacyTypeFor(input.type),
      requesterId,
      slug: randomUUID(),
    },
    select: privacySelect,
  });

  const decodedRequest = decodeRowResult(privacyRecordSchema, requestRow);

  if (Result.isFailure(decodedRequest)) {
    return Result.fail(decodedRequest.failure);
  }

  const request = decodedRequest.success;

  const auditEvents: AuditInput[] = [
    {
      action: "privacy_request.submit",
      actorId: input.actorId,
      actorRole: input.actorRole,
      outcome: "done",
      targetId: request.slug,
      targetType: "privacy_request",
    },
  ];

  const adminRows = await db.user.findMany({
    select: { email: true, id: true },
    where: { role: "admin", status: "active" },
  });

  const admins = Result.all(
    adminRows.map((row) => decodeRowResult(adminEmailRowSchema, row))
  );

  if (Result.isFailure(admins)) {
    return Result.fail(admins.failure);
  }

  const noticeEvents: ReportingNoticeEvent[] = admins.success.map(
    (admin) =>
      ({
        availableAt: input.now,
        recipient: { email: admin.email, userId: String(admin.id) },
        relatedId: request.slug,
        relatedType: "privacy_request",
        template: adminNoticeTemplates.dataRequest,
        variables: {
          studentId:
            decodedRequester.success.studentProfile?.studentId ??
            String(requesterId),
        },
      }) satisfies ReportingNoticeEvent
  );

  return Result.map(
    toDataRequestRow(request, input.now),
    (dataRequest) =>
      ({
        auditEvents,
        dataRequest,
        noticeEvents,
      }) satisfies SubmitDataRequestOutcome
  );
};

const decideDataRequestData = async (
  db: Db,
  input: DataRequestDecisionInput
) => {
  const currentRow = await db.privacyRequest.findUnique({
    select: privacySelect,
    where: { slug: input.id },
  });

  if (currentRow === null) {
    throw reportingNotFoundError("data_request_not_found");
  }

  const decodedCurrent = decodeRowResult(privacyRecordSchema, currentRow);

  if (Result.isFailure(decodedCurrent)) {
    return Result.fail(decodedCurrent.failure);
  }

  const current = decodedCurrent.success;

  if (current.status !== "pending" && current.status !== "under_review") {
    throw reportingConflictError("the_request_already_has_a_decision");
  }

  const requestRow = await db.privacyRequest.update({
    data: {
      decidedAt: input.now,
      decisionReason: input.reason,
      handlerId: toBigIntId(input.actorId),
      status: input.decision === "approved" ? "approved" : "rejected",
    },
    select: privacySelect,
    where: { slug: input.id },
  });

  const decodedRequest = decodeRowResult(privacyRecordSchema, requestRow);

  if (Result.isFailure(decodedRequest)) {
    return Result.fail(decodedRequest.failure);
  }

  const request = decodedRequest.success;

  const auditEvents: AuditInput[] = [
    {
      action: "privacy_request.decide",
      actorId: input.actorId,
      actorRole: input.actorRole,
      metadata: { actionTaken: input.actionTaken, decision: input.decision },
      outcome: "done",
      reason: input.reason,
      targetId: request.slug,
      targetType: "privacy_request",
    },
  ];

  return Result.map(
    toDataRequestRow(request, input.now, input.actionTaken),
    (dataRequest) =>
      ({ auditEvents, dataRequest }) satisfies DecideDataRequestOutcome
  );
};

const outcomeFrom = (value: Prisma.JsonValue) => {
  if (!Predicate.isObject(value)) {
    return "done";
  }

  const { outcome } = value;

  return Schema.is(Schema.String)(outcome) ? outcome : "done";
};

const archiveTermItems = async (db: Db, range: DateRange | undefined) => {
  const terms = await db.academicTerm.findMany({
    orderBy: { archivedAt: "desc" },
    select: {
      academicYear: true,
      archivedAt: true,
      semester: true,
      slug: true,
      status: true,
    },
    where: { archivedAt: archivedWhere(range) },
  });

  return Result.map(
    Result.all(
      terms.map((row) => decodeRowResult(archivedTermItemSchema, row))
    ),
    (decoded) =>
      decoded.map((term) => ({
        archivedAt: term.archivedAt?.toISOString() ?? "",
        href: `/admin/terms/${term.slug}`,
        id: term.slug,
        subtitle: `${termCodeFor(term)} · ${capitalise(term.status)}`,
        title: termLabel(term),
        type: "term" as const,
      }))
  );
};

const archiveSectionItems = async (db: Db, range: DateRange | undefined) => {
  const sections = await db.section.findMany({
    include: {
      program: { select: { abbreviation: true } },
      term: { select: { academicYear: true, semester: true } },
    },
    orderBy: { archivedAt: "desc" },
    where: { archivedAt: archivedWhere(range) },
  });

  return Result.map(
    Result.all(
      sections.map((row) => decodeRowResult(archivedSectionItemSchema, row))
    ),
    (decoded) =>
      decoded.map((section) => ({
        archivedAt: section.archivedAt?.toISOString() ?? "",
        href: `/admin/sections/${section.slug}`,
        id: section.slug,
        subtitle: `${section.program.abbreviation.toUpperCase()} · ${termCodeFor(section.term)}`,
        title: section.generatedName,
        type: "section" as const,
      }))
  );
};

const placementArchiveDate = (placement: {
  completedAt: Date | null;
  endedAt: Date | null;
  updatedAt: Date;
}) => placement.completedAt ?? placement.endedAt ?? placement.updatedAt;

const archivePlacementItems = async (db: Db, range: DateRange | undefined) => {
  const placements = await db.placement.findMany({
    include: {
      company: { select: { registeredName: true } },
      student: {
        select: {
          name: true,
          studentProfile: { select: { studentId: true } },
        },
      },
    },
    orderBy: { updatedAt: "desc" },
    where: { status: { in: [...terminalPlacementStatuses] } },
  });

  const decodedPlacements = Result.all(
    placements.map((row) => decodeRowResult(archivedPlacementItemSchema, row))
  );

  return decodedPlacements.pipe(
    Result.map((decoded) =>
      decoded
        .filter((placement) => inRange(placementArchiveDate(placement), range))
        .map((placement) => ({
          archivedAt: placementArchiveDate(placement).toISOString(),
          href: `/admin/placements/${placement.slug}`,
          id: placement.slug,
          subtitle: `${placement.student.studentProfile?.studentId ?? ""} · ${placement.company.registeredName}`,
          title: placement.student.name,
          type: "placement" as const,
        }))
    )
  );
};

const archiveAuditItems = async (db: Db, range: DateRange | undefined) => {
  const where: Prisma.AuditLogWhereInput = {};

  if (range !== undefined) {
    where.createdAt = range;
  }

  const events = await db.auditLog.findMany({
    orderBy: { createdAt: "desc" },
    select: {
      action: true,
      createdAt: true,
      entityId: true,
      entitySlug: true,
      entityType: true,
      id: true,
      newValues: true,
    },
    take: 500,
    where,
  });

  return Result.map(
    Result.all(
      events.map((row) => decodeRowResult(archiveAuditEventSchema, row))
    ),
    (decoded) =>
      decoded.map((event) => ({
        archivedAt: event.createdAt.toISOString(),
        href: `/admin/audit?targetType=${encodeURIComponent(event.entityType)}&targetId=${encodeURIComponent(event.entitySlug ?? (event.entityId === null ? "" : String(event.entityId)))}`,
        id: String(event.id),
        subtitle: `${event.entityType} · ${outcomeFrom(event.newValues)}`,
        title: event.action,
        type: "audit" as const,
      }))
  );
};

const listArchiveData = async (db: Db, filter: ArchiveFilter) => {
  const range = dateRange(filter.from, filter.to);
  const type = filter.type ?? "all";

  const items = Result.all({
    audit:
      type === "all" || type === "audit"
        ? await archiveAuditItems(db, range)
        : Result.succeed([] satisfies ArchiveItem[]),
    placement:
      type === "all" || type === "placement"
        ? await archivePlacementItems(db, range)
        : Result.succeed([] satisfies ArchiveItem[]),
    section:
      type === "all" || type === "section"
        ? await archiveSectionItems(db, range)
        : Result.succeed([] satisfies ArchiveItem[]),
    term:
      type === "all" || type === "term"
        ? await archiveTermItems(db, range)
        : Result.succeed([] satisfies ArchiveItem[]),
  });

  return items.pipe(
    Result.map((archiveItems) => {
      const rows: ArchiveItem[] = [
        ...archiveItems.term,
        ...archiveItems.section,
        ...archiveItems.placement,
        ...archiveItems.audit,
      ];

      rows.sort((left, right) =>
        right.archivedAt.localeCompare(left.archivedAt)
      );

      return { rowCount: rows.length, rows };
    })
  );
};

interface ArchivedPlacementLike {
  readonly company: { readonly registeredName: string };
  readonly completedAt: Date | null;
  readonly documentSubmissions: readonly {
    readonly approvedVersionId: bigint | null;
  }[];
  readonly endedAt: Date | null;
  readonly enrollment: { readonly term: TermLike } | null;
  readonly officialCompletionDate: Date | null;
  readonly officialStartDate: Date | null;
  readonly program: { readonly abbreviation: string };
  readonly requiredHoursSnapshot: number;
  readonly slug: string;
  readonly status: string;
  readonly student: {
    readonly name: string;
    readonly studentProfile: { readonly studentId: string } | null;
  };
  readonly updatedAt: Date;
  readonly weeklyReports: readonly {
    readonly supportingFileId: bigint | null;
  }[];
}

const toArchivedPlacementRecord = (placementInput: ArchivedPlacementLike) =>
  Result.map(
    decodeRowResult(archivedPlacementRecordSchema, placementInput),
    (placement) => {
      const documents =
        placement.weeklyReports.filter(
          (report) => report.supportingFileId !== null
        ).length +
        placement.documentSubmissions.filter(
          (submission) => submission.approvedVersionId !== null
        ).length;

      return {
        archivedAt: placementArchiveDate(placement).toISOString(),
        children: [
          {
            label: "Document submissions",
            value: `${placement.documentSubmissions.length} on file`,
          },
          {
            label: "Weekly reports",
            value: `${placement.weeklyReports.length} on file`,
          },
          { label: "Documents", value: `${documents} on file` },
        ],
        fields: [
          { label: "Student", value: placement.student.name },
          {
            label: "Student ID",
            value: placement.student.studentProfile?.studentId ?? "",
          },
          { label: "Company", value: placement.company.registeredName },
          {
            label: "Program",
            value: placement.program.abbreviation.toUpperCase(),
          },
          {
            label: "Term",
            value: placement.enrollment?.term
              ? termCodeFor(placement.enrollment.term)
              : "",
          },
          {
            label: "Period",
            value: `${isoDayOrEmpty(placement.officialStartDate)} to ${isoDayOrEmpty(placement.officialCompletionDate ?? placement.endedAt)}`,
          },
          {
            label: "Course hours",
            value: String(placement.requiredHoursSnapshot),
          },
          { label: "Status", value: humanLabel(placement.status) },
        ],
        id: placement.slug,
        title: `${placement.student.name} at ${placement.company.registeredName}`,
        type: "placement",
      } satisfies ArchiveRecord;
    }
  );

const readArchivedPlacement = async (db: Db, id: string) => {
  const placementRow = await db.placement.findUnique({
    include: {
      company: { select: { registeredName: true } },
      documentSubmissions: { select: { approvedVersionId: true } },
      enrollment: {
        select: {
          term: { select: { academicYear: true, semester: true } },
        },
      },
      program: { select: { abbreviation: true } },
      student: {
        select: {
          name: true,
          studentProfile: { select: { studentId: true } },
        },
      },
      weeklyReports: { select: { supportingFileId: true } },
    },
    where: { slug: id },
  });

  if (placementRow === null) {
    return Result.succeed(null);
  }

  const decoded = decodeRowResult(archivedPlacementRecordSchema, placementRow);

  if (Result.isFailure(decoded)) {
    return Result.fail(decoded.failure);
  }

  if (!isTerminalStatus(decoded.success.status)) {
    return Result.succeed(null);
  }

  return toArchivedPlacementRecord(decoded.success);
};

const readArchivedTerm = async (db: Db, id: string) => {
  const termRow = await db.academicTerm.findUnique({
    include: { _count: { select: { sections: true } } },
    where: { slug: id },
  });

  if (termRow === null) {
    return Result.succeed(null);
  }

  const decoded = decodeRowResult(archivedTermRecordSchema, termRow);

  if (Result.isFailure(decoded)) {
    return Result.fail(decoded.failure);
  }

  const term = decoded.success;

  if (term.archivedAt === null) {
    return Result.succeed(null);
  }

  return Result.succeed({
    archivedAt: term.archivedAt.toISOString(),
    children: [{ label: "Sections", value: String(term._count.sections) }],
    fields: [
      { label: "Code", value: termCodeFor(term) },
      { label: "Name", value: termLabel(term) },
      {
        label: "Period",
        value: `${isoDayOrEmpty(term.startDate)} to ${isoDayOrEmpty(term.endDate)}`,
      },
      { label: "State", value: capitalise(term.status) },
    ],
    id: term.slug,
    title: termLabel(term),
    type: "term",
  } satisfies ArchiveRecord);
};

const readArchivedSection = async (db: Db, id: string) => {
  const sectionRow = await db.section.findUnique({
    include: {
      _count: { select: { enrollments: true } },
      program: { select: { abbreviation: true } },
      term: { select: { academicYear: true, semester: true } },
    },
    where: { slug: id },
  });

  if (sectionRow === null) {
    return Result.succeed(null);
  }

  const decoded = decodeRowResult(archivedSectionRecordSchema, sectionRow);

  if (Result.isFailure(decoded)) {
    return Result.fail(decoded.failure);
  }

  const section = decoded.success;

  if (section.archivedAt === null) {
    return Result.succeed(null);
  }

  return Result.succeed({
    archivedAt: section.archivedAt.toISOString(),
    children: [
      { label: "Enrollments", value: String(section._count.enrollments) },
    ],
    fields: [
      { label: "Code", value: section.generatedName },
      {
        label: "Program",
        value: section.program.abbreviation.toUpperCase(),
      },
      { label: "Term", value: termCodeFor(section.term) },
      { label: "Year level", value: String(section.yearLevel) },
    ],
    id: section.slug,
    title: section.generatedName,
    type: "section",
  } satisfies ArchiveRecord);
};

interface ArchivedAuditLike {
  readonly action: string;
  readonly createdAt: Date;
  readonly entityId: bigint | null;
  readonly entitySlug: string | null;
  readonly entityType: string;
  readonly id: bigint;
  readonly newValues: Prisma.JsonValue;
  readonly reason: string | null;
}

const toArchivedAuditRecord = (eventInput: ArchivedAuditLike) =>
  Result.map(
    decodeRowResult(archivedAuditRecordSchema, eventInput),
    (event) => {
      const target =
        event.entitySlug ??
        (event.entityId === null ? "" : String(event.entityId));

      return {
        archivedAt: event.createdAt.toISOString(),
        children: [],
        fields: [
          { label: "Action", value: event.action },
          { label: "Target", value: `${event.entityType} ${target}` },
          { label: "Outcome", value: capitalise(outcomeFrom(event.newValues)) },
          { label: "Reason", value: event.reason ?? "No reason" },
          { label: "Time", value: event.createdAt.toISOString() },
        ],
        id: String(event.id),
        title: event.action,
        type: "audit",
      } satisfies ArchiveRecord;
    }
  );

const readArchivedAudit = async (db: Db, id: string) => {
  const numericId = toBigIntId(id);

  if (numericId === null) {
    return Result.succeed(null);
  }

  const eventRow = await db.auditLog.findUnique({
    where: { id: numericId },
  });

  if (eventRow === null) {
    return Result.succeed(null);
  }

  return toArchivedAuditRecord(eventRow);
};

const readArchiveRecordData = async (
  db: Db,
  input: { id: string; type: string }
) => {
  let result: Result.Result<ArchiveRecord | null, RowDecodeError>;

  if (input.type === "placement") {
    result = await readArchivedPlacement(db, input.id);
  } else if (input.type === "term") {
    result = await readArchivedTerm(db, input.id);
  } else if (input.type === "section") {
    result = await readArchivedSection(db, input.id);
  } else if (input.type === "audit") {
    result = await readArchivedAudit(db, input.id);
  } else {
    result = Result.succeed(null);
  }

  return result;
};

const createReportingRepositoryFor = (db: Db) => {
  const repository: ReportingRepositoryContract = {
    archivePlacements: (input) =>
      Effect.tryPromise({
        catch: () => reportingDatabaseError("could_not_archive_the_placements"),
        try: async () => await archivePlacementsData(db, input),
      }),
    decideDataRequest: (input) =>
      dbResultCall(
        "could_not_decide_the_data_request",
        async () => await decideDataRequestData(db, input)
      ),
    latestClosedTerm: Effect.flatMap(
      Effect.tryPromise({
        catch: () => reportingDatabaseError("could_not_read_the_closed_term"),
        try: async () =>
          await db.academicTerm.findFirst({
            orderBy: { endDate: "desc" },
            select: { endDate: true },
            where: { status: "closed" },
          }),
      }),
      (term) =>
        term === null
          ? Effect.succeed(null)
          : Effect.map(
              decodeRowEffect(endDateRowSchema, term, (cause) =>
                reportingDatabaseError("could_not_read_the_closed_term", cause)
              ),
              (decoded) => ({ endsAt: decoded.endDate.toISOString() })
            )
    ),
    listAccreditationCompliance: (filter) =>
      dbResultCall(
        "could_not_read_the_compliance_report",
        async () => await listAccreditationData(db, filter)
      ),
    listAdviserWorkload: (filter) =>
      dbResultCall(
        "could_not_read_the_workload_report",
        async () => await listAdviserWorkloadData(db, filter)
      ),
    listArchive: (filter) =>
      dbResultCall(
        "could_not_read_the_archive",
        async () => await listArchiveData(db, filter)
      ),
    listCompanyEngagement: (filter) =>
      dbResultCall(
        "could_not_read_the_engagement_report",
        async () => await listCompanyEngagementData(db, filter)
      ),
    listDataRequests: (input) =>
      dbResultCall(
        "could_not_read_the_data_requests",
        async () => await listDataRequestsData(db, input)
      ),
    listDataRequestsForActor: (input) =>
      dbResultCall(
        "could_not_read_the_data_requests",
        async () => await listDataRequestsForActorData(db, input)
      ),
    listStudentProgress: (filter) =>
      dbResultCall(
        "could_not_read_the_progress_report",
        async () => await listStudentProgressData(db, filter)
      ),
    readAdminGlobal: (filter) =>
      dbResultCall(
        "could_not_read_the_admin_global_report",
        async () => await readAdminGlobalData(db, filter)
      ),
    readAdminQueue: (input) =>
      dbResultCall(
        "could_not_read_the_admin_queue",
        async () => await readAdminQueueData(db, input)
      ),
    readArchiveRecord: (input) =>
      dbResultCall(
        "could_not_read_the_archived_record",
        async () => await readArchiveRecordData(db, input)
      ),
    readOjtAggregate: (filter) =>
      dbResultCall(
        "could_not_read_the_ojt_totals",
        async () => await readOjtAggregateData(db, filter)
      ),
    submitDataRequest: (input) =>
      dbResultCall(
        "could_not_submit_the_data_request",
        async () => await submitDataRequestData(db, input)
      ),
  };

  return repository;
};

const runOnRepository = <A, E>(
  use: (repository: ReportingRepositoryContract) => Effect.Effect<A, E>
) => withActiveDatabase((db) => use(createReportingRepositoryFor(db)));

export const createPrismaReportingRepository = () => {
  const repository: ReportingRepositoryContract = {
    archivePlacements: (input) =>
      runOnRepository((repo) => repo.archivePlacements(input)),
    decideDataRequest: (input) =>
      runOnRepository((repo) => repo.decideDataRequest(input)),
    latestClosedTerm: runOnRepository((repo) => repo.latestClosedTerm),
    listAccreditationCompliance: (filter) =>
      runOnRepository((repo) => repo.listAccreditationCompliance(filter)),
    listAdviserWorkload: (filter) =>
      runOnRepository((repo) => repo.listAdviserWorkload(filter)),
    listArchive: (filter) =>
      runOnRepository((repo) => repo.listArchive(filter)),
    listCompanyEngagement: (filter) =>
      runOnRepository((repo) => repo.listCompanyEngagement(filter)),
    listDataRequests: (input) =>
      runOnRepository((repo) => repo.listDataRequests(input)),
    listDataRequestsForActor: (input) =>
      runOnRepository((repo) => repo.listDataRequestsForActor(input)),
    listStudentProgress: (filter) =>
      runOnRepository((repo) => repo.listStudentProgress(filter)),
    readAdminGlobal: (filter) =>
      runOnRepository((repo) => repo.readAdminGlobal(filter)),
    readAdminQueue: (input) =>
      runOnRepository((repo) => repo.readAdminQueue(input)),
    readArchiveRecord: (input) =>
      runOnRepository((repo) => repo.readArchiveRecord(input)),
    readOjtAggregate: (filter) =>
      runOnRepository((repo) => repo.readOjtAggregate(filter)),
    submitDataRequest: (input) =>
      runOnRepository((repo) => repo.submitDataRequest(input)),
  };

  return repository;
};
