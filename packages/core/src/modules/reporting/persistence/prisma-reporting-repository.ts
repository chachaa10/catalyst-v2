import { all, and, or } from "@catalyst-v2/db";
import type { Condition, ModelAccessor } from "@catalyst-v2/db";
import type { PlacementStatus as DbPlacementStatus } from "@catalyst-v2/db/enums";
import type { Contract } from "@catalyst-v2/db/generated8";
import type { AuditInput } from "@core/modules/audit/audit.public";
import type {
  AccreditationComplianceRow,
  AdminQueueSnapshot,
  CountRow,
  ReportingRepository as ReportingRepositoryService,
} from "@core/modules/reporting/application/ports/reporting-repository";
import type { ReportingDatabaseReason } from "@core/modules/reporting/application/reporting-errors";
import {
  isReportingError,
  reportingDatabaseError,
} from "@core/modules/reporting/application/reporting-errors";
import { isArchiveType } from "@core/modules/reporting/domain/archive";
import type {
  ArchiveField,
  ArchiveFilter,
  ArchiveItem,
  ArchivePagination,
  ArchiveRestore,
  ArchiveRecord,
} from "@core/modules/reporting/domain/archive";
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
import { Effect, Result } from "effect";

import {
  adminTermRowSchema,
  adviserWorkloadPlacementSchema,
  accreditationCompanySchema,
  companyEngagementSchema,
  companyStatusGroupRowSchema,
  endDateRowSchema,
  idRowSchema,
  ojtPlacementSchema,
  placementStatusGroupRowSchema,
  programGroupRowSchema,
  programLabelRowSchema,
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

const hasText = (value: string | null | undefined): value is string =>
  value !== null && value !== undefined && value.length > 0;

const isoDate = (value: Date | null | undefined) =>
  value ? value.toISOString() : null;

const isoDay = (value: Date | string | null | undefined) => {
  if (value === null || value === undefined) {
    return null;
  }

  return value instanceof Date ? value.toISOString().slice(0, 10) : value;
};

const dayString = (value: Date) => value.toISOString().slice(0, 10);

const dayStart = (value: string) => new Date(`${value}T00:00:00.000Z`);

const dayDate = (value: string | null) =>
  value === null ? null : dayStart(value);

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

const maxIso = (values: readonly (Date | null)[]) => {
  let latest: Date | null = null;

  for (const value of values) {
    if (value !== null && (latest === null || value > latest)) {
      latest = value;
    }
  }

  return isoDate(latest);
};

type ConditionFor<A> = (x: A) => Condition<Contract>;

type PlacementAccessor = ModelAccessor<Contract, "Placement", "public">;

type CompanyAccessor = ModelAccessor<Contract, "Company", "public">;

type PostingAccessor = ModelAccessor<Contract, "Posting", "public">;

type AuditLogAccessor = ModelAccessor<Contract, "AuditLog", "public">;

type AdviserAssignmentAccessor = ModelAccessor<
  Contract,
  "AdviserAssignment",
  "public"
>;

type PlacementWhere = ConditionFor<PlacementAccessor>;

const emptyWhere: PlacementWhere = () => all();

const activeAssignmentWhere = (a: AdviserAssignmentAccessor) =>
  and(a.status.eq("active"), a.revokedAt.eq(null));

type CompanyWhere = ConditionFor<CompanyAccessor>;

type PostingWhere = ConditionFor<PostingAccessor>;

type AuditLogWhere = ConditionFor<AuditLogAccessor>;

const combine = (
  ...conditions: readonly (Condition<Contract> | undefined)[]
) => {
  const present = conditions.filter(
    (condition): condition is Condition<Contract> => condition !== undefined
  );

  return present.length === 0 ? all() : and(...present);
};

const extendWhere: <A>(
  where: ConditionFor<A>,
  extend: (x: A) => Condition<Contract> | undefined
) => ConditionFor<A> = (where, extend) => (x) => combine(where(x), extend(x));

const resolveProgramId = async (db: Db, value: string | null | undefined) => {
  if (!hasText(value)) {
    return Result.succeed<bigint | null>(null);
  }

  if (isNumericId(value)) {
    return Result.succeed<bigint | null>(BigInt(value));
  }

  const program = await db.orm.public.Program.where({ slug: value })
    .select("id")
    .first();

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

  const company = await db.orm.public.Company.where({ slug: value })
    .select("id")
    .first();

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

  const term = await db.orm.public.AcademicTerm.where({ slug: value })
    .select("id")
    .first();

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

  const section = await db.orm.public.Section.where({ slug: value })
    .select("id")
    .first();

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

  const user = await db.orm.public.User.where({ slug: value })
    .select("id")
    .first();

  return user === null
    ? Result.succeed<bigint | null>(-1n)
    : Result.map(decodeRowResult(idRowSchema, user), (row) => row.id);
};

const activeTermId = async (db: Db) => {
  const term = await db.orm.public.AcademicTerm.where({ status: "active" })
    .select("id")
    .first();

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

const withTerm = (where: PlacementWhere, termId: bigint | null) =>
  extendWhere(where, (x) =>
    termId === null ? undefined : x.enrollment.some((e) => e.termId.eq(termId))
  );

const withProgram = (where: PlacementWhere, programId: bigint | null) =>
  extendWhere(where, (x) =>
    programId === null ? undefined : x.programId.eq(programId)
  );

const termWindowFor = async (db: Db, termId: bigint | null) => {
  if (termId === null || termId === -1n) {
    return Result.succeed(null);
  }

  const term = await db.orm.public.AcademicTerm.where({ id: termId })
    .select("endDate", "startDate")
    .first();

  if (term === null) {
    return Result.succeed(null);
  }

  return Result.map(
    decodeRowResult(termWindowRowSchema, {
      endDate: dayStart(term.endDate),
      startDate: dayStart(term.startDate),
    }),
    (decoded) => ({
      endsAt: decoded.endDate,
      startsAt: decoded.startDate,
    })
  );
};

const overrideWhere: (
  window: { endsAt: Date; startsAt: Date } | null
) => AuditLogWhere = (window) => (x) =>
  combine(
    x.action.in([...overrideActionKeys]),
    window === null
      ? undefined
      : and(x.createdAt.gte(window.startsAt), x.createdAt.lte(window.endsAt))
  );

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
  let where = emptyWhere;
  where = withProgram(where, programId);
  where = withTerm(where, termId);

  const statuses = dbPlacementStatusesFor(filter.status);

  if (statuses !== null) {
    where = extendWhere(where, (x) => x.status.in([...statuses]));
  }

  const placementRows = await db.orm.public.Placement.where(where)
    .include("enrollment", (enrollment) =>
      enrollment.include("term", (term) =>
        term.select("academicYear", "semester", "slug")
      )
    )
    .include("program", (program) =>
      program.select("abbreviation", "requiredHoursDefault", "slug")
    )
    .include("timeRecords", (record) =>
      record.select("renderedMinutes").where({ status: "approved" })
    )
    .select("status")
    .all();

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

interface CompletionFilterInput {
  readonly adviserId: bigint | null;
  readonly companyId: bigint | null;
  readonly internalOnly: boolean | undefined;
  readonly range: DateRange | undefined;
  readonly sectionId: bigint | null;
  readonly statuses: readonly DbPlacementStatus[] | null;
}

const completionFilters = (
  x: PlacementAccessor,
  input: CompletionFilterInput
) => {
  const conditions: (Condition<Contract> | undefined)[] = [];

  if (input.adviserId !== null) {
    conditions.push(x.adviserId.eq(input.adviserId));
  }

  if (input.companyId !== null) {
    conditions.push(x.companyId.eq(input.companyId));
  }

  if (input.internalOnly === true) {
    conditions.push(x.externalRequestId.eq(null), x.source.eq("internal"));
  }

  if (input.sectionId !== null) {
    conditions.push(x.sectionId.eq(input.sectionId));
  }

  if (input.statuses !== null) {
    conditions.push(x.status.in([...input.statuses]));
  }

  if (input.range !== undefined) {
    conditions.push(
      and(
        ...(input.range.gte === undefined
          ? []
          : [x.officialCompletionDate.gte(dayString(input.range.gte))]),
        ...(input.range.lte === undefined
          ? []
          : [x.officialCompletionDate.lte(dayString(input.range.lte))])
      )
    );
  }

  return conditions;
};

const studentProgressWhere = async (
  db: Db,
  filter: ReportFilter,
  termId: bigint | null,
  range: DateRange | undefined
) => {
  const resolved = Result.all({
    adviserId: await resolveUserId(db, filter.adviserId),
    companyId: await resolveCompanyId(db, filter.companyId),
    programId: await resolveProgramId(db, filter.programId),
    sectionId: await resolveSectionId(db, filter.sectionCourseId),
  });

  if (Result.isFailure(resolved)) {
    return Result.fail(resolved.failure);
  }

  const { adviserId, companyId, programId, sectionId } = resolved.success;
  const statuses = completionDbStatusesFor(filter.status);

  let where = emptyWhere;
  where = withTerm(where, termId);
  where = withProgram(where, programId);
  where = extendWhere(where, (x) =>
    combine(
      ...completionFilters(x, {
        adviserId,
        companyId,
        sectionId,
        statuses,
        internalOnly: filter.internalOnly,
        range,
      })
    )
  );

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

  const placements = await db.orm.public.Placement.where(where)
    .include("company", (r) => r.select("registeredName"))
    .include("documentSubmissions", (r) => r.select("status"))
    .include("enrollment", (r) =>
      r.include("term", (term) => term.select("academicYear", "semester"))
    )
    .include("program", (r) => r.select("abbreviation"))
    .include("section", (r) => r.select("generatedName"))
    .include("student", (r) =>
      r.select("name").include("studentProfile", (p) => p.select("studentId"))
    )
    .include("timeRecords", (r) =>
      r.select("renderedMinutes").where({ status: "approved" })
    )
    .orderBy((x) => x.confirmedAt.desc())
    .all();

  const rows = Result.map(
    Result.all(
      placements.map((row) =>
        decodeRowResult(studentProgressPlacementSchema, {
          ...row,
          officialCompletionDate: dayDate(row.officialCompletionDate),
          officialStartDate: dayDate(row.officialStartDate),
        })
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

  let placementWhere = emptyWhere;
  placementWhere = withProgram(placementWhere, programId);
  placementWhere = withTerm(placementWhere, termId);
  placementWhere = extendWhere(placementWhere, (x) =>
    filter.internalOnly === true
      ? and(x.externalRequestId.eq(null), x.source.eq("internal"))
      : undefined
  );

  const postingWhere: PostingWhere = (x) =>
    programId === null
      ? all()
      : x.postingPrograms.some((p) => p.programId.eq(programId));

  const companyWhere: CompanyWhere = (x) =>
    companyId === null ? all() : x.id.eq(companyId);

  const companies = await db.orm.public.Company.where(companyWhere)
    .include("placements", (r) => r.select("status").where(placementWhere))
    .include("postings", (r) =>
      r
        .select("status")
        .where(postingWhere)
        .include("applications", (a) =>
          a.include("offers", (o) => o.select("id"))
        )
    )
    .orderBy((x) => x.registeredName.asc())
    .all();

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
  let where = emptyWhere;
  where = withTerm(where, termId);
  where = withProgram(where, programId);
  where = extendWhere(where, (x) =>
    combine(
      adviserId === null ? undefined : x.adviserId.eq(adviserId),
      sectionId === null ? undefined : x.sectionId.eq(sectionId)
    )
  );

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

  const placements = await db.orm.public.Placement.where(where)
    .include("adviser", (r) => r.select("id", "name"))
    .include("documentSubmissions", (r) => r.select("status"))
    .include("section", (r) => r.select("generatedName", "id"))
    .include("weeklyReports", (r) => r.select("status", "weekEndDate"))
    .select("status", "updatedAt")
    .all();

  const decoded = Result.all(
    placements.map((row) =>
      decodeRowResult(adviserWorkloadPlacementSchema, {
        ...row,
        weeklyReports: row.weeklyReports.map((report) => ({
          ...report,
          weekEndDate: dayStart(report.weekEndDate),
        })),
      })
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

type AccreditationRow = AccreditationComplianceRow;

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
        auditor: managerName,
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
  let placementWhere = emptyWhere;
  placementWhere = withTerm(placementWhere, termId);
  placementWhere = withProgram(placementWhere, programId);

  const where: CompanyWhere = (x) =>
    combine(
      companyId === null ? undefined : x.id.eq(companyId),
      companyManagerId === null
        ? undefined
        : x.employerUserId.eq(companyManagerId)
    );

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

  const companies = await db.orm.public.Company.where(where)
    .include("companyRepresentatives", (r) =>
      r.select("fullName").where({ status: "active" }).limit(1)
    )
    .include("employerUser", (r) => r.select("name"))
    .include("placements", (r) =>
      r
        .where(placementWhere)
        .include("enrollment", (e) =>
          e.include("term", (term) =>
            term.select("academicYear", "semester", "slug")
          )
        )
        .include("program", (p) => p.select("abbreviation", "id", "slug"))
    )
    .include("postings", (r) =>
      r.include("postingPrograms", (p) => p.select("programId"))
    )
    .orderBy((x) => x.registeredName.asc())
    .all();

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
  readonly byTerm: CountRow[];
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
  placementWhere: PlacementWhere,
  termId: bigint | null
) => {
  const [
    byProgram,
    byCompanyStatus,
    byPlacementStatus,
    termPlacements,
    updated,
  ] = await Promise.all([
    db.orm.public.Placement.where(placementWhere)
      .groupBy("programId")
      .aggregate((a) => ({ total: a.count() })),
    db.orm.public.Company.groupBy("status").aggregate((a) => ({
      total: a.count(),
    })),
    db.orm.public.Placement.where(placementWhere)
      .groupBy("status")
      .aggregate((a) => ({ total: a.count() })),
    db.orm.public.Placement.where(placementWhere)
      .include("enrollment", (e) =>
        e.include("term", (term) => term.select("academicYear", "semester"))
      )
      .all(),
    db.orm.public.Placement.where(placementWhere).aggregate((a) => ({
      max: a.max("updatedAt"),
    })),
  ]);

  const windowResult = await termWindowFor(db, termId);

  if (Result.isFailure(windowResult)) {
    return Result.fail(windowResult.failure);
  }

  const overrideCount = await db.orm.public.AuditLog.where(
    overrideWhere(windowResult.success)
  ).aggregate((a) => ({ total: a.count() }));

  const openOverrides = overrideCount.total;

  const decoded = Result.all({
    byCompanyStatus: Result.all(
      byCompanyStatus.map((row) =>
        decodeRowResult(companyStatusGroupRowSchema, {
          _count: { _all: row.total },
          status: row.status,
        })
      )
    ),
    byPlacementStatus: Result.all(
      byPlacementStatus.map((row) =>
        decodeRowResult(placementStatusGroupRowSchema, {
          _count: { _all: row.total },
          status: row.status,
        })
      )
    ),
    byProgram: Result.all(
      byProgram.map((row) =>
        decodeRowResult(programGroupRowSchema, {
          _count: { _all: row.total },
          programId: row.programId,
        })
      )
    ),
    termPlacements: Result.all(
      termPlacements.map((row) => decodeRowResult(termPlacementRowSchema, row))
    ),
    updated: decodeRowResult(updatedAtAggregateRowSchema, {
      _max: { updatedAt: updated.max },
    }),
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
  let placementWhere = emptyWhere;
  placementWhere = withProgram(placementWhere, programId);
  placementWhere = withTerm(placementWhere, termId);
  const partsResult = await fetchAdminGlobalParts(db, placementWhere, termId);

  if (Result.isFailure(partsResult)) {
    return Result.fail(partsResult.failure);
  }

  const parts = partsResult.success;

  const programs = await db.orm.public.Program.where((x) =>
    x.id.in(parts.byProgram.map((row) => row.programId))
  )
    .select("abbreviation", "id")
    .all();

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
  endDate: string;
  semester: string;
  slug: string;
  startDate: string;
  status: string;
}) =>
  Result.map(
    decodeRowResult(adminTermRowSchema, {
      ...termInput,
      endDate: dayStart(termInput.endDate),
      startDate: dayStart(termInput.startDate),
    }),
    (term) => ({
      code: termCodeFor(term),
      endsAt: term.endDate.toISOString(),
      id: term.slug,
      name: termLabel(term),
      startsAt: term.startDate.toISOString(),
      state: term.status,
    })
  );

const readCohort = async (db: Db, termId: bigint) => {
  const rows = await db.query(
    db.raw.sql`
      SELECT
        COUNT(DISTINCT e."student_id")::int AS "enrolled",
        COUNT(DISTINCT e."student_id") FILTER (WHERE p."id" IS NOT NULL)::int AS "withPlacement",
        COUNT(DISTINCT e."student_id") FILTER (WHERE p."official_start_date" IS NOT NULL)::int AS "deployed",
        COUNT(DISTINCT e."student_id") FILTER (
          WHERE p."status" = 'completed'::"PlacementStatus"
            AND p."completed_at" IS NOT NULL
        )::int AS "completed"
      FROM "public"."enrollments" AS e
      LEFT JOIN "public"."placements" AS p ON p."enrollment_id" = e."id"
      WHERE e."term_id" = ${termId}
    `
      .returnsRow({
        completed: "pg/int4@1",
        deployed: "pg/int4@1",
        enrolled: "pg/int4@1",
        withPlacement: "pg/int4@1",
      })
      .build()
  );

  const [counts] = rows;

  return counts === undefined
    ? { completed: 0, deployed: 0, enrolled: 0, withPlacement: 0 }
    : {
        completed: counts.completed,
        deployed: counts.deployed,
        enrolled: counts.enrolled,
        withPlacement: counts.withPlacement,
      };
};

const failedActivationEmails = async (db: Db) => {
  const latest = await db.orm.public.Job.where((x) =>
    and(x.jobType.eq("email_notification"), x.subjectType.eq("activation"))
  )
    .orderBy([(x) => x.subjectId.asc(), (x) => x.id.desc()])
    .distinctOn("subjectId")
    .select("status", "subjectId")
    .all();

  const ids = latest.flatMap((job) =>
    job.status === "failed" ? [job.subjectId] : []
  );

  if (ids.length === 0) {
    return [];
  }

  const users = await db.orm.public.User.where((x) =>
    and(
      x.id.in(ids),
      x.archivedAt.eq(null),
      x.banned.eq(false),
      x.status.eq("pending_activation"),
      x.role.in(["student", "adviser", "auditor"]),
      x.accounts.none()
    )
  )
    .select("email")
    .orderBy((x) => x.email.asc())
    .all();

  return users.map((user) => user.email);
};

const programsWithoutAdvisers = async (db: Db, termId: bigint) => {
  const programs = await db.orm.public.Program.where((x) =>
    and(
      x.archivedAt.eq(null),
      x.status.eq("active"),
      x.adviserAssignments.none((a) =>
        and(
          a.termId.eq(termId),
          a.status.eq("active"),
          a.revokedAt.eq(null),
          a.sectionId.eq(null),
          a.yearLevel.eq(null),
          a.adviser.some((u) =>
            and(
              u.role.eq("adviser"),
              u.archivedAt.eq(null),
              u.banned.eq(false),
              u.status.eq("active")
            )
          )
        )
      )
    )
  )
    .orderBy((x) => x.name.asc())
    .select("abbreviation", "name")
    .all();

  return programs.map((program) => `${program.abbreviation} · ${program.name}`);
};

const readAdminQueueData = async (db: Db, input: { now: Date }) => {
  const termRow = await db.orm.public.AcademicTerm.where({ status: "active" })
    .select(
      "academicYear",
      "endDate",
      "id",
      "semester",
      "slug",
      "startDate",
      "status"
    )
    .first();

  const near = new Date(input.now);
  near.setUTCDate(near.getUTCDate() + placementNearEndDays);

  const window = termRow
    ? {
        endsAt: dayStart(termRow.endDate),
        startsAt: dayStart(termRow.startDate),
      }
    : null;

  const [
    programs,
    activations,
    cohort,
    pendingCompanies,
    placementsNearEnd,
    openOverrides,
    failedNotices,
  ] = await Promise.all([
    termRow ? programsWithoutAdvisers(db, termRow.id) : [],
    failedActivationEmails(db),
    termRow ? readCohort(db, termRow.id) : null,
    db.orm.public.Company.where({ status: "pending_verification" })
      .aggregate((a) => ({ total: a.count() }))
      .then((result) => result.total),
    db.orm.public.Placement.where((x) =>
      and(
        x.officialCompletionDate.gte(dayString(input.now)),
        x.officialCompletionDate.lte(dayString(near)),
        x.status.in(["active", "pending_deployment"])
      )
    )
      .aggregate((a) => ({ total: a.count() }))
      .then((result) => result.total),
    db.orm.public.AuditLog.where(overrideWhere(window))
      .aggregate((a) => ({ total: a.count() }))
      .then((result) => result.total),
    db.orm.public.Job.where({ status: "failed" })
      .aggregate((a) => ({ total: a.count() }))
      .then((result) => result.total),
  ]);

  const counts = {
    failedNotices,
    openOverrides,
    pendingCompanies,
    placementsNearEnd,
    verificationCases: 0,
  };

  const result: Result.Result<AdminQueueSnapshot, RowDecodeError> =
    termRow === null
      ? Result.succeed({
          programs,
          activations,
          cohort: null,
          counts,
          term: null,
        })
      : Result.map(toAdminTerm(termRow), (adminTerm) => ({
          programs,
          activations,
          counts,
          cohort,
          term: adminTerm,
        }));

  return result;
};

const archivePlacementsData = async (
  db: Db,
  input: { before: Date; now: Date }
) => {
  const placementCount = await db.orm.public.Placement.where((x) =>
    and(
      or(
        x.completedAt.lte(input.before),
        x.endedAt.lte(input.before),
        x.officialCompletionDate.lte(dayString(input.before))
      ),
      x.status.in([...terminalPlacementStatuses])
    )
  ).aggregate((a) => ({ total: a.count() }));

  const placements = placementCount.total;

  return { documents: 0, placements };
};

interface SqlFragment {
  readonly strings: readonly string[];
  readonly values: readonly unknown[];
}

const sqlFragment = (
  strings: TemplateStringsArray,
  ...values: readonly unknown[]
): SqlFragment => ({
  strings: [...strings],
  values,
});

const textFragment = (value: string): SqlFragment => ({
  strings: [value],
  values: [],
});

const mergeFragments = (left: SqlFragment, right: SqlFragment): SqlFragment => {
  const leftStrings = left.strings;
  const rightStrings = right.strings;

  return {
    strings: [
      ...leftStrings.slice(0, -1),
      `${leftStrings.at(-1) ?? ""}${rightStrings[0] ?? ""}`,
      ...rightStrings.slice(1),
    ],
    values: [...left.values, ...right.values],
  };
};

const joinFragments = (
  fragments: readonly SqlFragment[],
  separator: string
): SqlFragment => {
  const first = fragments[0] ?? textFragment("");

  return fragments
    .slice(1)
    .reduce(
      (left, right) =>
        mergeFragments(mergeFragments(left, textFragment(separator)), right),
      first
    );
};

const rawSqlOf = (db: Db, fragment: SqlFragment) => {
  const strings = [...fragment.strings];
  const template = Object.assign(strings, {
    raw: [...fragment.strings],
  }) as unknown as TemplateStringsArray;

  return db.raw.sql(template, ...(fragment.values as never[]));
};

const archiveUnionFragment = (
  filter: ArchiveFilter,
  id: string | null
): SqlFragment => {
  const filterType = filter.type ?? "all";
  const range = dateRange(filter.from, filter.to);
  const hasFrom = range?.gte !== undefined;
  const hasTo = range?.lte !== undefined;
  const from = range?.gte?.toISOString() ?? "1970-01-01T00:00:00.000Z";
  const to = range?.lte?.toISOString() ?? "2999-12-31T23:59:59.999Z";
  const hasSlug = id !== null;
  const slug = id ?? "";
  const programType = filterType === "course" ? "course" : "program";
  const sources: SqlFragment[] = [];

  if (filterType === "all" || filterType === "term") {
    sources.push(sqlFragment`
      SELECT
        'term'::text AS "type",
        term.slug::text AS "id",
        term.archived_at AS "archived_at",
        (term.academic_year || ' ' || term.semester::text)::text AS "title",
        actor.name::text AS "actor_name",
        term.archive_reason::text AS "archive_reason",
        upper(term.academic_year || ' ' || term.semester::text)::text AS "field_1",
        (term.academic_year || ' ' || term.semester::text)::text AS "field_2",
        (to_char(term.start_date, 'YYYY-MM-DD') || ' to ' || to_char(term.end_date, 'YYYY-MM-DD'))::text AS "field_3",
        (upper(substr(term.status::text, 1, 1)) || substr(term.status::text, 2))::text AS "field_4",
        (SELECT count(*) FROM public.sections AS counted_section WHERE counted_section.term_id = term.id)::text AS "child_1_value",
        concat_ws(
          ' ',
          term.academic_year || ' ' || term.semester::text,
          term.slug,
          COALESCE(actor.name, 'Unknown') || ' · ' || COALESCE(term.archive_reason, 'No reason recorded'),
          upper(term.academic_year || ' ' || term.semester::text),
          term.academic_year || ' ' || term.semester::text,
          to_char(term.start_date, 'YYYY-MM-DD') || ' to ' || to_char(term.end_date, 'YYYY-MM-DD'),
          upper(substr(term.status::text, 1, 1)) || substr(term.status::text, 2),
          COALESCE(actor.name, 'Unknown'),
          COALESCE(term.archive_reason, 'No reason recorded')
        )::text AS "search_text"
      FROM public.academic_terms AS term
      LEFT JOIN public.users AS actor ON actor.id = term.archived_by_id
      WHERE term.archived_at IS NOT NULL
        AND (${hasFrom}::boolean IS FALSE OR term.archived_at >= ${from}::timestamptz)
        AND (${hasTo}::boolean IS FALSE OR term.archived_at <= ${to}::timestamptz)
        AND (${hasSlug}::boolean IS FALSE OR term.slug = ${slug}::text)
    `);
  }

  if (filterType === "all" || filterType === "section") {
    sources.push(sqlFragment`
      SELECT
        'section'::text AS "type",
        section.slug::text AS "id",
        section.archived_at AS "archived_at",
        section.generated_name::text AS "title",
        actor.name::text AS "actor_name",
        section.archive_reason::text AS "archive_reason",
        program.name::text AS "field_1",
        section_term.name::text AS "field_2",
        NULL::text AS "field_3",
        NULL::text AS "field_4",
        NULL::text AS "child_1_value",
        concat_ws(
          ' ',
          section.generated_name,
          section.slug,
          COALESCE(actor.name, 'Unknown') || ' · ' || COALESCE(section.archive_reason, 'No reason recorded'),
          COALESCE(program.name, ''),
          COALESCE(section_term.name, ''),
          COALESCE(actor.name, 'Unknown'),
          COALESCE(section.archive_reason, 'No reason recorded')
        )::text AS "search_text"
      FROM public.sections AS section
      LEFT JOIN public.users AS actor ON actor.id = section.archived_by_id
      LEFT JOIN public.programs AS program ON program.id = section.program_id
      LEFT JOIN public.academic_terms AS section_term ON section_term.id = section.term_id
      WHERE section.archived_at IS NOT NULL
        AND (${hasFrom}::boolean IS FALSE OR section.archived_at >= ${from}::timestamptz)
        AND (${hasTo}::boolean IS FALSE OR section.archived_at <= ${to}::timestamptz)
        AND (${hasSlug}::boolean IS FALSE OR section.slug = ${slug}::text)
    `);
  }

  if (
    filterType === "all" ||
    filterType === "program" ||
    filterType === "course"
  ) {
    sources.push(sqlFragment`
      SELECT
        ${programType}::text AS "type",
        program.slug::text AS "id",
        program.archived_at AS "archived_at",
        program.name::text AS "title",
        actor.name::text AS "actor_name",
        program.archive_reason::text AS "archive_reason",
        program.abbreviation::text AS "field_1",
        NULL::text AS "field_2",
        NULL::text AS "field_3",
        NULL::text AS "field_4",
        NULL::text AS "child_1_value",
        concat_ws(
          ' ',
          program.name,
          program.slug,
          COALESCE(actor.name, 'Unknown') || ' · ' || COALESCE(program.archive_reason, 'No reason recorded'),
          program.abbreviation,
          COALESCE(actor.name, 'Unknown'),
          COALESCE(program.archive_reason, 'No reason recorded')
        )::text AS "search_text"
      FROM public.programs AS program
      LEFT JOIN public.users AS actor ON actor.id = program.archived_by_id
      WHERE program.archived_at IS NOT NULL
        AND (${hasFrom}::boolean IS FALSE OR program.archived_at >= ${from}::timestamptz)
        AND (${hasTo}::boolean IS FALSE OR program.archived_at <= ${to}::timestamptz)
        AND (${hasSlug}::boolean IS FALSE OR program.slug = ${slug}::text)
    `);
  }

  if (filterType === "all" || filterType === "announcement") {
    sources.push(sqlFragment`
      SELECT
        'announcement'::text AS "type",
        announcement.slug::text AS "id",
        announcement.archived_at AS "archived_at",
        announcement.title::text AS "title",
        actor.name::text AS "actor_name",
        announcement.archive_reason::text AS "archive_reason",
        NULL::text AS "field_1",
        NULL::text AS "field_2",
        NULL::text AS "field_3",
        NULL::text AS "field_4",
        NULL::text AS "child_1_value",
        concat_ws(
          ' ',
          announcement.title,
          announcement.slug,
          COALESCE(actor.name, 'Unknown') || ' · ' || COALESCE(announcement.archive_reason, 'No reason recorded'),
          COALESCE(actor.name, 'Unknown'),
          COALESCE(announcement.archive_reason, 'No reason recorded')
        )::text AS "search_text"
      FROM public.announcements AS announcement
      LEFT JOIN public.users AS actor ON actor.id = announcement.archived_by_id
      WHERE announcement.archived_at IS NOT NULL
        AND (${hasFrom}::boolean IS FALSE OR announcement.archived_at >= ${from}::timestamptz)
        AND (${hasTo}::boolean IS FALSE OR announcement.archived_at <= ${to}::timestamptz)
        AND (${hasSlug}::boolean IS FALSE OR announcement.slug = ${slug}::text)
    `);
  }

  if (
    filterType === "all" ||
    filterType === "student" ||
    filterType === "staff"
  ) {
    sources.push(sqlFragment`
      SELECT
        (CASE WHEN account.role = 'student'::"UserRole" THEN 'student' ELSE 'staff' END)::text AS "type",
        account.slug::text AS "id",
        account.archived_at AS "archived_at",
        account.name::text AS "title",
        actor.name::text AS "actor_name",
        account.archive_reason::text AS "archive_reason",
        (upper(substr(account.role::text, 1, 1)) || substr(account.role::text, 2))::text AS "field_1",
        NULL::text AS "field_2",
        NULL::text AS "field_3",
        NULL::text AS "field_4",
        NULL::text AS "child_1_value",
        concat_ws(
          ' ',
          account.name,
          account.slug,
          COALESCE(actor.name, 'Unknown') || ' · ' || COALESCE(account.archive_reason, 'No reason recorded'),
          upper(substr(account.role::text, 1, 1)) || substr(account.role::text, 2),
          COALESCE(actor.name, 'Unknown'),
          COALESCE(account.archive_reason, 'No reason recorded')
        )::text AS "search_text"
      FROM public.users AS account
      LEFT JOIN public.users AS actor ON actor.id = account.archived_by_id
      WHERE account.archived_at IS NOT NULL
        AND (${hasFrom}::boolean IS FALSE OR account.archived_at >= ${from}::timestamptz)
        AND (${hasTo}::boolean IS FALSE OR account.archived_at <= ${to}::timestamptz)
        AND (${hasSlug}::boolean IS FALSE OR account.slug = ${slug}::text)
        AND account.role IN (
          'student'::"UserRole",
          'adviser'::"UserRole",
          'auditor'::"UserRole",
          'admin'::"UserRole"
        )
        AND (
          ${filterType}::text = 'all'
          OR (${filterType}::text = 'student' AND account.role = 'student'::"UserRole")
          OR (${filterType}::text = 'staff' AND account.role IN ('adviser'::"UserRole", 'auditor'::"UserRole", 'admin'::"UserRole"))
        )
    `);
  }

  return joinFragments(sources, " UNION ALL ");
};

const archiveCteFragment = (
  filter: ArchiveFilter,
  id: string | null
): SqlFragment =>
  mergeFragments(
    textFragment("WITH entries AS ("),
    mergeFragments(archiveUnionFragment(filter, id), textFragment(") "))
  );

const archiveQueryFragment = (filter: ArchiveFilter): string =>
  filter.search?.trim().toLowerCase() ?? "";

const archiveRowsFragment = (
  filter: ArchiveFilter,
  id: string | null,
  limit?: number,
  offset?: number
): SqlFragment => {
  const query = archiveQueryFragment(filter);
  const base = mergeFragments(
    archiveCteFragment(filter, id),
    sqlFragment`
      SELECT
        entries."type" AS "type",
        entries."id" AS "id",
        entries."archived_at" AS "archivedAt",
        entries."title" AS "title",
        entries."actor_name" AS "actorName",
        entries."archive_reason" AS "archiveReason",
        entries."field_1" AS "field1",
        entries."field_2" AS "field2",
        entries."field_3" AS "field3",
        entries."field_4" AS "field4",
        entries."child_1_value" AS "child1",
        count(*) OVER ()::int AS "total"
      FROM entries
      WHERE (
        ${query}::text = ''
        OR strpos(lower(entries."search_text"), ${query}::text) > 0
      )
      ORDER BY
        entries."archived_at" DESC,
        entries."type" COLLATE "C" DESC,
        entries."id" COLLATE "C" ASC
    `
  );

  return limit === undefined
    ? base
    : mergeFragments(base, sqlFragment` LIMIT ${limit} OFFSET ${offset ?? 0}`);
};

const archiveCountFragment = (
  filter: ArchiveFilter,
  id: string | null
): SqlFragment => {
  const query = archiveQueryFragment(filter);

  return mergeFragments(
    archiveCteFragment(filter, id),
    sqlFragment`
      SELECT count(*)::int AS "total"
      FROM entries
      WHERE (
        ${query}::text = ''
        OR strpos(lower(entries."search_text"), ${query}::text) > 0
      )
    `
  );
};

interface ArchiveQueryRow {
  readonly actorName: string | null;
  readonly archiveReason: string | null;
  readonly archivedAt: Date;
  readonly child1: string | null;
  readonly field1: string | null;
  readonly field2: string | null;
  readonly field3: string | null;
  readonly field4: string | null;
  readonly id: string;
  readonly title: string;
  readonly total: number;
  readonly type: string;
}

const archiveRowSpec = {
  actorName: { codecId: "pg/text@1", nullable: true },
  archiveReason: { codecId: "pg/text@1", nullable: true },
  archivedAt: "pg/timestamptz-date@1",
  child1: { codecId: "pg/text@1", nullable: true },
  field1: { codecId: "pg/text@1", nullable: true },
  field2: { codecId: "pg/text@1", nullable: true },
  field3: { codecId: "pg/text@1", nullable: true },
  field4: { codecId: "pg/text@1", nullable: true },
  id: "pg/text@1",
  title: "pg/text@1",
  total: "pg/int4@1",
  type: "pg/text@1",
} as const;

const queryArchiveRows = async (
  db: Db,
  filter: ArchiveFilter,
  id: string | null,
  limit?: number,
  offset?: number
) => {
  const plan = rawSqlOf(db, archiveRowsFragment(filter, id, limit, offset))
    .returnsRow(archiveRowSpec)
    .build();

  return await db.query(plan);
};

const queryArchiveTotal = async (
  db: Db,
  filter: ArchiveFilter,
  id: string | null
) => {
  const plan = rawSqlOf(db, archiveCountFragment(filter, id))
    .returnsRow({ total: "pg/int4@1" })
    .build();
  const rows = await db.query(plan);

  return rows[0]?.total ?? 0;
};

const mapArchiveRow = (
  row: ArchiveQueryRow
): (ArchiveItem & ArchiveRecord) | null => {
  if (!isArchiveType(row.type)) {
    return null;
  }

  const type = row.type;
  const actor = row.actorName ?? "Unknown";
  const reason = row.archiveReason ?? "No reason recorded";
  let fields: ArchiveField[] = [];
  let children: ArchiveField[] = [];

  switch (type) {
    case "term": {
      fields = [
        { label: "Code", value: row.field1 ?? "" },
        { label: "Name", value: row.field2 ?? "" },
        { label: "Period", value: row.field3 ?? "" },
        { label: "State", value: row.field4 ?? "" },
      ];
      children = [{ label: "Sections", value: row.child1 ?? "0" }];
      break;
    }
    case "section": {
      fields = [
        { label: "Program", value: row.field1 ?? "" },
        { label: "Term", value: row.field2 ?? "" },
      ];
      break;
    }
    case "program":
    case "course": {
      fields = [{ label: "Code", value: row.field1 ?? "" }];
      break;
    }
    case "student":
    case "staff": {
      fields = [{ label: "Role", value: row.field1 ?? "" }];
      break;
    }
    default: {
      break;
    }
  }

  return {
    type,
    id: row.id,
    archivedAt: row.archivedAt.toISOString(),
    title: row.title,
    href: `/admin/archive?id=${encodeURIComponent(row.id)}&recordType=${type}`,
    subtitle: `${actor} · ${reason}`,
    children,
    fields: [
      ...fields,
      { label: "Archived by", value: actor },
      { label: "Reason", value: reason },
    ],
  };
};

const mapArchiveRows = (
  rows: readonly ArchiveQueryRow[]
): (ArchiveItem & ArchiveRecord)[] => {
  const mapped: (ArchiveItem & ArchiveRecord)[] = [];

  for (const row of rows) {
    const item = mapArchiveRow(row);

    if (item !== null) {
      mapped.push(item);
    }
  }

  return mapped;
};

const listArchiveData = async (
  db: Db,
  filter: ArchiveFilter,
  pagination?: ArchivePagination
) => {
  if (pagination === undefined) {
    const rows = mapArchiveRows(await queryArchiveRows(db, filter, null));

    return Result.succeed({ rows, rowCount: rows.length });
  }

  const size = Math.max(1, Math.trunc(pagination.size));
  const requestedPage = Math.max(1, Math.trunc(pagination.page));
  let rawRows = await queryArchiveRows(
    db,
    filter,
    null,
    size,
    (requestedPage - 1) * size
  );
  let rowCount = rawRows[0]?.total ?? 0;

  if (rawRows.length === 0) {
    rowCount = await queryArchiveTotal(db, filter, null);

    if (rowCount > 0) {
      const pageCount = Math.max(1, Math.ceil(rowCount / size));
      const current = Math.min(requestedPage, pageCount);
      rawRows = await queryArchiveRows(
        db,
        filter,
        null,
        size,
        (current - 1) * size
      );
    }
  }

  return Result.succeed({
    rows: mapArchiveRows(rawRows),
    rowCount,
  });
};

const readArchiveRecordData = async (
  db: Db,
  input: { id: string; type: string }
) => {
  if (!isArchiveType(input.type) || !input.id) {
    return Result.succeed(null);
  }

  const rawRows = await queryArchiveRows(
    db,
    { type: input.type },
    input.id,
    1,
    0
  );

  return Result.succeed(mapArchiveRows(rawRows)[0] ?? null);
};

const restoreData = async (db: Db, input: ArchiveRestore) => {
  const actorId = BigInt(input.actorId);

  const admin = await db.orm.public.User.where((x) =>
    and(
      x.id.eq(actorId),
      x.role.eq("admin"),
      x.status.eq("active"),
      x.banned.eq(false),
      x.archivedAt.eq(null)
    )
  ).first();

  if (!admin || !isArchiveType(input.type)) {
    return null;
  }

  const result = await readArchiveRecordData(db, input);

  if (
    Result.isFailure(result) ||
    !result.success ||
    result.success.archivedAt !== input.archivedAt
  ) {
    return null;
  }

  const archivedAt = new Date(input.archivedAt);

  const where = (x: {
    slug: { eq: (v: string) => Condition<Contract> };
    archivedAt: { eq: (v: Date) => Condition<Contract> };
  }) => and(x.slug.eq(input.id), x.archivedAt.eq(archivedAt));

  const data = { archivedAt: null, archivedById: null, archiveReason: null };

  let count = 0;

  switch (input.type) {
    case "student":
    case "staff": {
      const roles =
        input.type === "student"
          ? ["student" as const]
          : ["adviser" as const, "auditor" as const, "admin" as const];

      count = await db.orm.public.User.where((x) =>
        and(
          where(x),
          x.id.neq(actorId),
          x.role.in(roles),
          x.adviserAssignmentsAdviser.none(activeAssignmentWhere)
        )
      ).updateAndCount({ ...data, status: "deactivated" });
      break;
    }

    case "term": {
      const term = await db.orm.public.AcademicTerm.where(where)
        .select("status")
        .first();

      if (!term) {
        return null;
      }

      count = await db.orm.public.AcademicTerm.where((x) =>
        and(
          where(x),
          x.status.eq(term.status),
          x.adviserAssignments.none(activeAssignmentWhere)
        )
      ).updateAndCount({
        ...data,
        status: term.status === "archived" ? "closed" : term.status,
        updatedById: actorId,
      });
      break;
    }

    case "program":
    case "course": {
      count = await db.orm.public.Program.where((x) =>
        and(where(x), x.adviserAssignments.none(activeAssignmentWhere))
      ).updateAndCount({ ...data, status: "inactive" });
      break;
    }

    case "section": {
      count = await db.orm.public.Section.where((x) =>
        and(
          where(x),
          x.adviserAssignments.none(activeAssignmentWhere),
          x.program.some((p) =>
            and(p.archivedAt.eq(null), p.status.eq("active"))
          ),
          x.term.some((t) =>
            and(t.archivedAt.eq(null), t.status.in(["active", "upcoming"]))
          )
        )
      ).updateAndCount({ ...data, status: "active", updatedById: actorId });
      break;
    }

    case "announcement": {
      count = await db.orm.public.Announcement.where((x) =>
        and(
          where(x),
          or(
            x.termId.eq(null),
            x.term.some((t) => t.archivedAt.eq(null))
          ),
          or(
            x.programId.eq(null),
            x.program.some((p) => p.archivedAt.eq(null))
          )
        )
      ).updateAndCount({ ...data, status: "draft", scheduledAudience: null });
      break;
    }

    default: {
      return null;
    }
  }

  if (!count) {
    return null;
  }

  return {
    actorId: input.actorId,
    actorRole: "admin",
    action: "archive.restore",
    targetType: input.type,
    targetId: input.id,
    outcome: "done",
    previousValues: {
      archivedAt: input.archivedAt,
      detail: result.success.subtitle,
    },
    metadata: { archivedAt: null },
  } satisfies AuditInput;
};

const createReportingRepositoryFor = (db: Db) => {
  const repository: ReportingRepositoryContract = {
    archivePlacements: (input) =>
      Effect.tryPromise({
        catch: () => reportingDatabaseError("could_not_archive_the_placements"),
        try: async () => await archivePlacementsData(db, input),
      }),
    latestClosedTerm: Effect.flatMap(
      Effect.tryPromise({
        catch: () => reportingDatabaseError("could_not_read_the_closed_term"),
        try: async () =>
          await db.orm.public.AcademicTerm.where({ status: "closed" })
            .select("endDate")
            .orderBy((x) => x.endDate.desc())
            .first(),
      }),
      (term) =>
        term === null
          ? Effect.succeed(null)
          : Effect.map(
              decodeRowEffect(
                endDateRowSchema,
                { endDate: dayStart(term.endDate) },
                (cause) =>
                  reportingDatabaseError(
                    "could_not_read_the_closed_term",
                    cause
                  )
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
    restoreArchive: (input) =>
      Effect.tryPromise({
        try: async () => await restoreData(db, input),
        catch: (cause) => reportingDatabaseError("archive_audit", cause),
      }),
    listArchive: (filter, pagination) =>
      dbResultCall(
        "could_not_read_the_archive",
        async () => await listArchiveData(db, filter, pagination)
      ),
    listCompanyEngagement: (filter) =>
      dbResultCall(
        "could_not_read_the_engagement_report",
        async () => await listCompanyEngagementData(db, filter)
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
    latestClosedTerm: runOnRepository((repo) => repo.latestClosedTerm),
    listAccreditationCompliance: (filter) =>
      runOnRepository((repo) => repo.listAccreditationCompliance(filter)),
    listAdviserWorkload: (filter) =>
      runOnRepository((repo) => repo.listAdviserWorkload(filter)),
    restoreArchive: (input) =>
      runOnRepository((repo) => repo.restoreArchive(input)),
    listArchive: (filter, pagination) =>
      runOnRepository((repo) => repo.listArchive(filter, pagination)),
    listCompanyEngagement: (filter) =>
      runOnRepository((repo) => repo.listCompanyEngagement(filter)),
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
  };

  return repository;
};
