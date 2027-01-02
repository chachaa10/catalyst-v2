import type {
  Database,
  DatabaseClient,
  ResultType,
  Condition,
  ModelAccessor,
} from "@catalyst-v2/db";
import { and, or } from "@catalyst-v2/db";
import type { Contract } from "@catalyst-v2/db/generated8";
import {
  hoursGate,
  weekNumberFor,
} from "@core/modules/ojt-records/ojt-records.public";
import { placementNotFoundError } from "@core/modules/placements/application/placement-errors";
import type {
  AdviserQueueRead,
  PlacementReadsRepository,
} from "@core/modules/placements/application/ports/placement-reads-repository";
import type {
  AdviserPlacementRow,
  NarrativeHistoryRow,
  NarrativeQueueRow,
  NarrativeStatusView,
  PlacementStatusView,
  SectionCourseContext,
  StudentPlacementView,
  WarStatusView,
  WarSubmissionHistoryRow,
  WarWeekView,
  FileRef,
} from "@core/modules/placements/domain/placement-views";
import { warWeekStatus } from "@core/modules/placements/domain/placement-views";
import { toBigIntId } from "@core/shared/keys";
import type { RowDecodeError } from "@core/shared/persistence-row";
import { decodeRowResult, liftRowResult } from "@core/shared/persistence-row";
import { repositoryOnActiveDatabase } from "@core/shared/transaction";
import type { Schema } from "effect";
import { Effect, pipe, Result } from "effect";

import { asPlacementError } from "./persistence-errors";
import {
  adviserPlacementRowSchema,
  journalAggregateRowSchema,
  narrativeRecordSchema,
  placementAdviserScopeAssignmentSchema,
  placementApprovedMinutesRowSchema,
  sectionAssignmentRowSchema,
  sectionContextRowSchema,
  studentEnrollmentContextRowSchema,
  studentPlacementRecordSchema,
  timeRecordAggregateRowSchema,
  weeklyRecordSchema,
} from "./placements-row-schemas";

type PlacementReadsRepositoryContract = PlacementReadsRepository["Service"];

type Client = DatabaseClient;

type PlacementDatabaseReason = Parameters<typeof asPlacementError>[1];

const decode = <A>(
  reason: PlacementDatabaseReason,
  result: Result.Result<A, RowDecodeError>
) => liftRowResult(result, (cause) => asPlacementError(cause, reason));

const dbResultCall = <A>(
  reason: PlacementDatabaseReason,
  run: () => Promise<Result.Result<A, RowDecodeError>>
) =>
  Effect.gen(function* dbResultCallEffect() {
    const result = yield* Effect.tryPromise({
      catch: (cause) => asPlacementError(cause, reason),
      try: run,
    });

    return yield* decode(reason, result);
  });

const parseDate = (value: string) => new Date(`${value}T00:00:00.000Z`);

const requireRelation = <T>(value: T | null) => {
  if (value === null) {
    throw placementNotFoundError("placement");
  }

  return value;
};

const placementStatusToDomain: (status: string) => PlacementStatusView = (
  status
) => {
  if (status === "completed") {
    return "completed";
  }

  if (status === "cancelled" || status === "terminated") {
    return "ended";
  }

  return "active";
};

const narrativeStatusToDomain: (
  status: string | null | undefined
) => NarrativeStatusView = (status) => {
  if (status === "submitted" || status === "under_review") {
    return "in_review";
  }

  if (status === "approved") {
    return "accepted";
  }

  if (status === "needs_revision" || status === "rejected") {
    return "returned";
  }

  return "none";
};

const warStatusToDomain: (status: string) => WarStatusView = (status) => {
  if (status === "submitted") {
    return "in_review";
  }

  if (status === "approved") {
    return "recorded";
  }

  if (status === "needs_revision" || status === "rejected") {
    return "returned";
  }

  return "draft";
};

const warSubmissionStatusToDomain: (
  status: string
) => Exclude<WarStatusView, "none" | "draft"> = (status) => {
  if (status === "approved") {
    return "recorded";
  }

  if (status === "needs_revision" || status === "rejected") {
    return "returned";
  }

  return "in_review";
};

interface FileRecord {
  originalFilename: string;
  sizeBytes: bigint;
  slug: string;
}

const fileOf = (record: FileRecord | null | undefined) => {
  if (!record) {
    return null;
  }

  return {
    documentId: record.slug,
    fileName: record.originalFilename,
    sizeBytes: Number(record.sizeBytes),
  };
};

const emptyFile: FileRef = { documentId: "", fileName: "", sizeBytes: 0 };

const approvedSum = (rows: { renderedMinutes: number | null }[]) =>
  rows.reduce((total, row) => total + (row.renderedMinutes ?? 0), 0);

const ongoingStatuses = [
  "pending_requirements",
  "pending_deployment",
  "active",
  "inactive",
  "pending_completion_review",
] as const;

interface WeekAggregate {
  approvedMinutes: number;
  draftDayCount: number;
  draftMinutes: number;
}

interface PlacementAggregate {
  journals: Date[];
  records: { approved: boolean; minutes: number; workDate: Date }[];
}

const inWeek = (date: Date, start: Date, end: Date) =>
  date.getTime() >= start.getTime() && date.getTime() <= end.getTime();

const aggregatesFor: (
  client: Client,
  placementIds: bigint[]
) => Promise<
  Result.Result<Map<bigint, PlacementAggregate>, RowDecodeError>
> = async (client: Client, placementIds: bigint[]) => {
  if (placementIds.length === 0) {
    return Result.succeed(new Map<bigint, PlacementAggregate>());
  }

  const timeRows = await client.orm.public.TimeRecord.select(
    "placementId",
    "renderedMinutes",
    "status",
    "workDate"
  )
    .where((row) => row.placementId.in(placementIds))
    .all();

  const recordsResult = Result.all(
    timeRows.map((row) =>
      decodeRowResult(timeRecordAggregateRowSchema, {
        ...row,
        workDate: parseDate(row.workDate),
      })
    )
  );

  if (Result.isFailure(recordsResult)) {
    return Result.fail(recordsResult.failure);
  }

  const journalRows = await client.orm.public.DailyJournal.select(
    "journalDate",
    "placementId"
  )
    .where((row) => row.placementId.in(placementIds))
    .all();

  const journalsResult = Result.all(
    journalRows.map((row) =>
      decodeRowResult(journalAggregateRowSchema, {
        ...row,
        journalDate: parseDate(row.journalDate),
      })
    )
  );

  if (Result.isFailure(journalsResult)) {
    return Result.fail(journalsResult.failure);
  }

  const grouped = new Map<bigint, PlacementAggregate>();

  for (const row of recordsResult.success) {
    const entry = grouped.get(row.placementId) ?? { journals: [], records: [] };

    entry.records.push({
      approved: row.status === "approved",
      minutes: row.renderedMinutes ?? 0,
      workDate: row.workDate,
    });
    grouped.set(row.placementId, entry);
  }

  for (const row of journalsResult.success) {
    const entry = grouped.get(row.placementId) ?? { journals: [], records: [] };

    entry.journals.push(row.journalDate);
    grouped.set(row.placementId, entry);
  }

  return Result.succeed(grouped);
};

const weekAggregateOf = (
  grouped: PlacementAggregate | undefined,
  start: Date,
  end: Date
) => {
  if (grouped === undefined) {
    return { approvedMinutes: 0, draftDayCount: 0, draftMinutes: 0 };
  }

  return {
    approvedMinutes: grouped.records
      .filter((row) => row.approved && inWeek(row.workDate, start, end))
      .reduce((total, row) => total + row.minutes, 0),
    draftDayCount: grouped.journals.filter((date) => inWeek(date, start, end))
      .length,
    draftMinutes: grouped.records
      .filter((row) => inWeek(row.workDate, start, end))
      .reduce((total, row) => total + row.minutes, 0),
  };
};

const weeklyQuery = (client: DatabaseClient) =>
  client.orm.public.WeeklyReport.select(
    "createdAt",
    "reviewFeedback",
    "reviewedAt",
    "slug",
    "status",
    "submittedAt",
    "updatedAt",
    "weekEndDate",
    "weekStartDate"
  )
    .orderBy((report) => report.weekStartDate.asc())
    .include("placement", (placement) =>
      placement
        .select("confirmedAt", "id", "slug")
        .include("company", (company) => company.select("registeredName"))
        .include("student", (user) => user.select("name"))
    )
    .include("supportingFile", (file) =>
      file.select("checksumSha256", "originalFilename", "sizeBytes", "slug")
    );

type WeeklyRecord = ResultType<ReturnType<typeof weeklyQuery>>;

const toWeeklySchemaRow = (row: WeeklyRecord) => ({
  ...row,
  placement: {
    ...requireRelation(row.placement),
    company: requireRelation(requireRelation(row.placement).company),
    student: requireRelation(requireRelation(row.placement).student),
  },
  weekEndDate: parseDate(row.weekEndDate),
  weekStartDate: parseDate(row.weekStartDate),
});

type DecodedWeekly = Schema.Schema.Type<typeof weeklyRecordSchema>;

const toWarWeek = (
  record: DecodedWeekly,
  placementSlug: string,
  confirmedAt: Date,
  studentName: string,
  aggregate: WeekAggregate
) => {
  const status = warStatusToDomain(record.status);

  const draft =
    status === "draft"
      ? {
          dayCount: aggregate.draftDayCount,
          updatedAt: record.updatedAt.toISOString(),
          weeklyMinutes: aggregate.draftMinutes,
        }
      : null;

  const returned = status === "returned";

  return Result.succeed({
    canEditDraft: status === "draft" || returned,
    decidedAt: record.reviewedAt?.toISOString() ?? null,
    draft,
    draftDays: null,
    id: record.slug,
    placementId: placementSlug,
    returnReason: returned ? record.reviewFeedback : null,
    revision: record.submittedAt === null ? 0 : 1,
    signedFile: fileOf(record.supportingFile),
    status: warWeekStatus({
      draftExists: status === "draft",
      latestStatus:
        status === "in_review" || status === "recorded" || status === "returned"
          ? status
          : null,
    }),
    studentName,
    submittedAt: record.submittedAt?.toISOString() ?? null,
    totalMinutes: aggregate.approvedMinutes,
    weekEnd: record.weekEndDate.toISOString(),
    weekNumber: weekNumberFor(confirmedAt, record.weekStartDate),
    weekStart: record.weekStartDate.toISOString(),
  } satisfies WarWeekView);
};

const toWarWeeks: (
  client: Client,
  recordsInput: WeeklyRecord[]
) => Promise<Result.Result<WarWeekView[], RowDecodeError>> = async (
  client: Client,
  recordsInput: WeeklyRecord[]
) => {
  const recordsResult = Result.all(
    recordsInput.map((row) =>
      decodeRowResult(weeklyRecordSchema, toWeeklySchemaRow(row))
    )
  );

  if (Result.isFailure(recordsResult)) {
    return Result.fail(recordsResult.failure);
  }

  const records = recordsResult.success;
  const placementIds = [...new Set(records.map((row) => row.placement.id))];
  const groupedResult = await aggregatesFor(client, placementIds);

  return pipe(
    groupedResult,
    Result.flatMap((grouped) =>
      Result.all(
        records.map((record) =>
          toWarWeek(
            record,
            record.placement.slug,
            record.placement.confirmedAt,
            record.placement.student.name,
            weekAggregateOf(
              grouped.get(record.placement.id),
              record.weekStartDate,
              record.weekEndDate
            )
          )
        )
      )
    )
  );
};

const narrativeQuery = (client: DatabaseClient) =>
  client.orm.public.DocumentSubmission.select(
    "createdAt",
    "reviewFeedback",
    "reviewedAt",
    "slug",
    "status",
    "submittedAt"
  )
    .orderBy((row) => row.createdAt.asc())
    .include("placement", (placement) =>
      placement
        .select("carryOverMinutes", "id", "requiredHoursSnapshot", "slug")
        .include("company", (company) => company.select("registeredName"))
        .include("student", (user) => user.select("name"))
    )
    .include("documentSubmissionVersions", (version) =>
      version
        .orderBy((v) => v.versionNo.desc())
        .limit(1)
        .include("file", (file) =>
          file.select("originalFilename", "sizeBytes", "slug")
        )
    );

type NarrativeRecord = ResultType<ReturnType<typeof narrativeQuery>>;

const toNarrativeSchemaRow = (row: NarrativeRecord) => ({
  ...row,
  documentSubmissionVersions: row.documentSubmissionVersions.map((version) => ({
    ...version,
    file: requireRelation(version.file),
  })),
  placement: {
    ...requireRelation(row.placement),
    company: requireRelation(requireRelation(row.placement).company),
    student: requireRelation(requireRelation(row.placement).student),
  },
});

const toNarrative: (
  recordInput: NarrativeRecord,
  recordedMinutes: number
) => Result.Result<NarrativeHistoryRow, RowDecodeError> = (
  recordInput: NarrativeRecord,
  recordedMinutes: number
) =>
  Result.map(
    decodeRowResult(narrativeRecordSchema, toNarrativeSchemaRow(recordInput)),
    (record) => {
      const [latest] = record.documentSubmissionVersions;

      return {
        decidedAt: record.reviewedAt?.toISOString() ?? null,
        id: record.slug,
        recordedMinutes,
        returnReason: record.reviewFeedback,
        revision: latest?.versionNo ?? 0,
        signedFile: fileOf(latest?.file) ?? emptyFile,
        status: narrativeStatusToDomain(record.status),
        submittedAt: (record.submittedAt ?? record.createdAt).toISOString(),
        targetMinutes: record.placement.requiredHoursSnapshot * 60,
      } satisfies NarrativeHistoryRow;
    }
  );

const approvedMinutesByPlacement: (
  client: Client,
  placementIds: bigint[]
) => Promise<Result.Result<Map<bigint, number>, RowDecodeError>> = async (
  client: Client,
  placementIds: bigint[]
) => {
  if (placementIds.length === 0) {
    return Result.succeed(new Map<bigint, number>());
  }

  const groupedRows = await client.orm.public.TimeRecord.where((row) =>
    and(row.placementId.in(placementIds), row.status.eq("approved"))
  )
    .groupBy("placementId")
    .aggregate((aggregate) => ({
      renderedMinutes: aggregate.sum("renderedMinutes"),
    }));

  return Result.map(
    Result.all(
      groupedRows.map((row) =>
        decodeRowResult(placementApprovedMinutesRowSchema, row)
      )
    ),
    (rows) =>
      new Map(
        rows.map((row) => [row.placementId, row.renderedMinutes ?? 0] as const)
      )
  );
};

const resultMap = Result.map;

type PlacementPredicate = (
  x: ModelAccessor<Contract, "Placement", "public">
) => Condition<Contract>;

const adviserPlacementWhere: (
  db: DatabaseClient,
  adviserId: bigint
) => Promise<Result.Result<PlacementPredicate, RowDecodeError>> = async (
  db,
  adviserId
) => {
  const rows = await db.orm.public.AdviserAssignment.select(
    "programId",
    "sectionId",
    "termId"
  )
    .include("section", (section) => section.select("programId", "termId"))
    .where({ adviserId, revokedAt: null, status: "active" })
    .orderBy((row) => row.createdAt.asc())
    .all();

  const scopesResult = Result.all(
    rows.map((row) =>
      decodeRowResult(placementAdviserScopeAssignmentSchema, row)
    )
  );

  return resultMap(scopesResult, (decoded) => {
    const scopes = decoded.flatMap((row) => {
      const programId = row.programId ?? row.section?.programId ?? null;

      return programId === null
        ? []
        : [{ programId, sectionId: row.sectionId, termId: row.termId }];
    });

    return scopes.length === 0
      ? (x) => x.id.eq(-1n)
      : (x) =>
          and(
            x.adviserId.eq(adviserId),
            or(
              ...scopes.map((scope) =>
                and(
                  x.programId.eq(scope.programId),
                  or(
                    x.enrollment.some((enrollment) =>
                      enrollment.termId.eq(scope.termId)
                    ),
                    and(
                      x.enrollmentId.eq(null),
                      x.section.some((section) =>
                        section.termId.eq(scope.termId)
                      )
                    )
                  ),
                  ...(scope.sectionId === null
                    ? []
                    : [x.sectionId.eq(scope.sectionId)])
                )
              )
            )
          );
  });
};

const listAdviserPlacementsFor: (
  db: Database,
  adviserId: string
) => Promise<Result.Result<AdviserPlacementRow[], RowDecodeError>> = async (
  db: Database,
  adviserId: string
) => {
  const parsed = toBigIntId(adviserId);

  if (parsed === null) {
    return Result.succeed([]);
  }

  const placementWhereResult = await adviserPlacementWhere(db, parsed);

  if (Result.isFailure(placementWhereResult)) {
    return Result.fail(placementWhereResult.failure);
  }

  const rows = await db.orm.public.Placement.select(
    "carryOverMinutes",
    "confirmedAt",
    "id",
    "officialStartDate",
    "requiredHoursSnapshot",
    "slug",
    "status"
  )
    .orderBy([(p) => p.status.asc(), (p) => p.confirmedAt.desc()])
    .where(placementWhereResult.success)
    .include("company", (company) => company.select("registeredName"))
    .include("program", (program) => program.select("abbreviation"))
    .include("section", (section) => section.select("generatedName"))
    .include("student", (user) => user.select("name"))
    .include("weeklyReports", (report) =>
      report.where({ status: "submitted" }).count()
    )
    .include("documentSubmissions", (submission) =>
      submission
        .orderBy((s) => s.createdAt.desc())
        .limit(1)
        .where((s) =>
          s.requirement.some((requirement) =>
            requirement.slug.like("narrative-report%")
          )
        )
        .select("status")
    )
    .all();

  const approvedResult = await approvedMinutesByPlacement(
    db,
    rows.map((row) => row.id)
  );

  if (Result.isFailure(approvedResult)) {
    return Result.fail(approvedResult.failure);
  }

  const approvedByPlacement = approvedResult.success;

  return Result.all(
    rows.map((rowInput) =>
      Result.map(
        decodeRowResult(adviserPlacementRowSchema, {
          ...rowInput,
          _count: { weeklyReports: rowInput.weeklyReports },
          company: requireRelation(rowInput.company),
          officialStartDate: parseDateNullable(rowInput.officialStartDate),
          program: requireRelation(rowInput.program),
          student: requireRelation(rowInput.student),
        }),
        (row) =>
          ({
            companyName: row.company.registeredName,
            hours: {
              recordedMinutes:
                row.carryOverMinutes + (approvedByPlacement.get(row.id) ?? 0),
              targetMinutes: row.requiredHoursSnapshot * 60,
            },
            id: row.slug,
            narrativeStatus: narrativeStatusToDomain(
              row.documentSubmissions[0]?.status
            ),
            programCode: row.program.abbreviation,
            sectionCourseCode: row.section?.generatedName ?? "",
            startedAt: (row.officialStartDate ?? row.confirmedAt).toISOString(),
            status: placementStatusToDomain(row.status),
            studentName: row.student.name,
            warInReview: row._count.weeklyReports,
          }) satisfies AdviserPlacementRow
      )
    )
  );
};

const parseDateNullable = (value: string | null) =>
  value === null ? null : parseDate(value);

const normalizeSectionContext = <
  T extends {
    section: {
      enrollments: number;
      generatedName: string;
      program: unknown;
      slug: string;
      term: unknown;
    } | null;
  },
>(
  row: T
) =>
  row.section === null
    ? { ...row, section: null }
    : {
        ...row,
        section: {
          ...row.section,
          _count: { enrollments: row.section.enrollments },
        },
      };

const listAdviserSectionContextsFor: (
  db: Database,
  userId: string
) => Promise<Result.Result<SectionCourseContext[], RowDecodeError>> = async (
  db: Database,
  userId: string
) => {
  const parsed = toBigIntId(userId);

  if (parsed === null) {
    return Result.succeed([]);
  }

  const rows = await db.orm.public.AdviserAssignment.select("slug")
    .orderBy((assignment) =>
      assignment.section.generatedName.asc({ nulls: "last" })
    )
    .where((assignment) =>
      and(
        assignment.adviserId.eq(parsed),
        assignment.revokedAt.eq(null),
        assignment.sectionId.isNotNull(),
        assignment.status.eq("active")
      )
    )
    .include("adviser", (user) => user.select("name"))
    .include("section", (section) =>
      section
        .select("generatedName", "slug")
        .include("program", (program) =>
          program.select("abbreviation", "name", "requiredHoursDefault")
        )
        .include("term", (term) => term.select("slug"))
        .include("enrollments", (enrollment) =>
          enrollment.where({ status: "enrolled" }).count()
        )
    )
    .all();

  return Result.map(
    Result.all(
      rows.map((rowInput) =>
        decodeRowResult(
          sectionContextRowSchema,
          normalizeSectionContext({
            ...rowInput,
            adviser: requireRelation(rowInput.adviser),
          })
        )
      )
    ),
    (decoded) =>
      decoded.flatMap((row) =>
        row.section === null
          ? []
          : [
              {
                adviserName: row.adviser.name,
                code: row.section.generatedName,
                id: row.slug,
                ojtTargetMinutes: row.section.program.requiredHoursDefault * 60,
                programCode: row.section.program.abbreviation,
                programName: row.section.program.name,
                studentCount: row.section._count.enrollments,
                termCode: row.section.term.slug,
              } satisfies SectionCourseContext,
            ]
      )
  );
};

interface SectionAssignment {
  adviser: { name: string };
  sectionId: bigint | null;
  slug: string;
}

const assignmentsForSections: (
  db: Database,
  sectionIds: bigint[]
) => Promise<Result.Result<SectionAssignment[], RowDecodeError>> = async (
  db: Database,
  sectionIds: bigint[]
) => {
  if (sectionIds.length === 0) {
    return Result.succeed([]);
  }

  const rows = await db.orm.public.AdviserAssignment.select("sectionId", "slug")
    .orderBy((row) => row.createdAt.asc())
    .where((row) => and(row.sectionId.in(sectionIds), row.status.eq("active")))
    .include("adviser", (user) => user.select("name"))
    .all();

  return Result.all(
    rows.map((row) =>
      decodeRowResult(sectionAssignmentRowSchema, {
        ...row,
        adviser: requireRelation(row.adviser),
      })
    )
  );
};

const firstAssignmentBySection = (assignments: SectionAssignment[]) => {
  const bySection = new Map<bigint, { name: string; slug: string }>();

  for (const assignment of assignments) {
    if (assignment.sectionId !== null && !bySection.has(assignment.sectionId)) {
      bySection.set(assignment.sectionId, {
        name: assignment.adviser.name,
        slug: assignment.slug,
      });
    }
  }

  return bySection;
};

const studentEnrollmentQuery = (client: DatabaseClient) =>
  client.orm.public.Enrollment.select("sectionId").include(
    "section",
    (section) =>
      section
        .select("generatedName", "slug")
        .include("program", (program) =>
          program.select("abbreviation", "name", "requiredHoursDefault")
        )
        .include("term", (term) => term.select("slug"))
        .include("enrollments", (enrollment) =>
          enrollment.where({ status: "enrolled" }).count()
        )
  );

type StudentEnrollmentRow = ResultType<
  ReturnType<typeof studentEnrollmentQuery>
>;

const studentContextRow: (
  rowInput: StudentEnrollmentRow,
  bySection: Map<bigint, { name: string; slug: string }>
) => Result.Result<SectionCourseContext[], RowDecodeError> = (
  rowInput: StudentEnrollmentRow,
  bySection: Map<bigint, { name: string; slug: string }>
) =>
  Result.map(
    decodeRowResult(
      studentEnrollmentContextRowSchema,
      normalizeSectionContext(rowInput)
    ),
    (row) =>
      row.section === null || row.sectionId === null
        ? []
        : [
            {
              adviserName: bySection.get(row.sectionId)?.name ?? null,
              code: row.section.generatedName,
              id: bySection.get(row.sectionId)?.slug ?? row.section.slug,
              ojtTargetMinutes: row.section.program.requiredHoursDefault * 60,
              programCode: row.section.program.abbreviation,
              programName: row.section.program.name,
              studentCount: row.section._count.enrollments,
              termCode: row.section.term.slug,
            } satisfies SectionCourseContext,
          ]
  );

const listStudentSectionContextsFor: (
  db: Database,
  userId: string
) => Promise<Result.Result<SectionCourseContext[], RowDecodeError>> = async (
  db: Database,
  userId: string
) => {
  const parsed = toBigIntId(userId);

  if (parsed === null) {
    return Result.succeed([]);
  }

  const enrollments = await studentEnrollmentQuery(db)
    .orderBy((row) => row.section.generatedName.asc({ nulls: "last" }))
    .where((row) =>
      and(
        row.sectionId.isNotNull(),
        row.status.eq("enrolled"),
        row.studentId.eq(parsed)
      )
    )
    .all();

  const sectionIds = [
    ...new Set(
      enrollments.flatMap((row) =>
        row.sectionId === null ? [] : [row.sectionId]
      )
    ),
  ];

  const assignmentsResult = await assignmentsForSections(db, sectionIds);

  if (Result.isFailure(assignmentsResult)) {
    return Result.fail(assignmentsResult.failure);
  }

  const bySection = firstAssignmentBySection(assignmentsResult.success);

  return Result.map(
    Result.all(enrollments.map((row) => studentContextRow(row, bySection))),
    (groups) => groups.flat()
  );
};

const studentPlacementQuery = (client: DatabaseClient) =>
  client.orm.public.Placement.select(
    "carryOverMinutes",
    "confirmedAt",
    "officialStartDate",
    "requiredHoursSnapshot",
    "slug",
    "source",
    "status",
    "supervisorName"
  )
    .orderBy((placement) => placement.confirmedAt.desc())
    .include("adviser", (user) => user.select("name"))
    .include("company", (company) => company.select("registeredName"))
    .include("program", (program) => program.select("abbreviation"))
    .include("section", (section) => section.select("generatedName"))
    .include("documentSubmissions", (submission) =>
      submission
        .orderBy((s) => s.createdAt.desc())
        .limit(1)
        .where((s) =>
          s.requirement.some((requirement) =>
            requirement.slug.like("narrative-report%")
          )
        )
        .select("status")
    )
    .include("timeRecords", (timeRecord) =>
      timeRecord.where({ status: "approved" }).select("renderedMinutes")
    );

type StudentPlacementRecord = ResultType<
  ReturnType<typeof studentPlacementQuery>
>;

const toStudentPlacementView: (
  recordInput: StudentPlacementRecord
) => Result.Result<StudentPlacementView, RowDecodeError> = (
  recordInput: StudentPlacementRecord
) =>
  Result.map(
    decodeRowResult(studentPlacementRecordSchema, {
      ...recordInput,
      company: requireRelation(recordInput.company),
      officialStartDate: parseDateNullable(recordInput.officialStartDate),
      program: requireRelation(recordInput.program),
    }),
    (record) => {
      const hours = {
        recordedMinutes:
          record.carryOverMinutes + approvedSum(record.timeRecords),
        targetMinutes: record.requiredHoursSnapshot * 60,
      };

      const gate = hoursGate(hours);
      const domainStatus = placementStatusToDomain(record.status);

      return {
        adviserName: record.adviser?.name ?? "",
        companyName: record.company.registeredName,
        hours,
        id: record.slug,
        narrativeStatus: narrativeStatusToDomain(
          record.documentSubmissions[0]?.status
        ),
        ojtComplete: domainStatus === "completed",
        pefBlockedReason: gate.reason,
        pefOpen: gate.open,
        programCode: record.program.abbreviation,
        route:
          record.source === "external"
            ? ("outside" as const)
            : ("portal" as const),
        sectionCourseCode: record.section?.generatedName ?? "",
        startedAt: (
          record.officialStartDate ?? record.confirmedAt
        ).toISOString(),
        status: domainStatus,
        supervisorName: record.supervisorName,
      } satisfies StudentPlacementView;
    }
  );

const findStudentPlacement = async (db: Database, studentId: bigint) =>
  (await studentPlacementQuery(db)
    .where((placement) =>
      and(
        placement.status.in([...ongoingStatuses]),
        placement.studentId.eq(studentId)
      )
    )
    .first()) ??
  (await studentPlacementQuery(db)
    .where({ status: "completed", studentId })
    .first());

const readStudentPlacementFor: (
  db: Database,
  userId: string
) => Promise<
  Result.Result<StudentPlacementView | null, RowDecodeError>
> = async (db: Database, userId: string) => {
  const parsed = toBigIntId(userId);

  if (parsed === null) {
    return Result.succeed(null);
  }

  const record = await findStudentPlacement(db, parsed);

  return record === null
    ? Result.succeed(null)
    : toStudentPlacementView(record);
};

const placeWhereFor: (
  db: Database,
  adviserId: string | null
) => Promise<Result.Result<PlacementPredicate | null, RowDecodeError>> = async (
  db,
  adviserId
) => {
  if (adviserId === null || adviserId === "") {
    return Result.succeed(null);
  }

  const parsed = toBigIntId(adviserId);

  return parsed === null
    ? Result.succeed((x) => x.id.eq(-1n))
    : await adviserPlacementWhere(db, parsed);
};

const listWarWeeksFor: (
  db: Database,
  input: { adviserId: string | null; placementId: string }
) => Promise<Result.Result<WarWeekView[], RowDecodeError>> = async (
  db: Database,
  input: { adviserId: string | null; placementId: string }
) => {
  const placeWhereResult = await placeWhereFor(db, input.adviserId);

  if (Result.isFailure(placeWhereResult)) {
    return Result.fail(placeWhereResult.failure);
  }

  const placeWhere = placeWhereResult.success;

  const records = await weeklyQuery(db)
    .where((report) =>
      report.placement.some((placement) =>
        and(
          placement.slug.eq(input.placementId),
          ...(placeWhere === null ? [] : [placeWhere(placement)])
        )
      )
    )
    .all();

  return await toWarWeeks(db, records);
};

const readWarWeekFor: (
  db: Database,
  input: { adviserId: string | null; reportId: string }
) => Promise<Result.Result<WarWeekView | null, RowDecodeError>> = async (
  db: Database,
  input: { adviserId: string | null; reportId: string }
) => {
  const placeWhereResult = await placeWhereFor(db, input.adviserId);

  if (Result.isFailure(placeWhereResult)) {
    return Result.fail(placeWhereResult.failure);
  }

  const placeWhere = placeWhereResult.success;

  const record = await weeklyQuery(db)
    .where((report) =>
      and(
        report.slug.eq(input.reportId),
        placeWhere === null
          ? report.placement.some()
          : report.placement.some(placeWhere)
      )
    )
    .first();

  if (record === null) {
    return Result.succeed(null);
  }

  const weeksResult = await toWarWeeks(db, [record]);

  return weeksResult.pipe(Result.map((weeks) => weeks[0] ?? null));
};

type WarSubmissionRecord = DecodedWeekly;

const toWarSubmissionRow = (
  record: WarSubmissionRecord,
  aggregate: WeekAggregate
) => {
  const status = warSubmissionStatusToDomain(record.status);
  const returned = status === "returned";

  return {
    contentSha256: record.supportingFile?.checksumSha256 ?? "",
    decidedAt: record.reviewedAt?.toISOString() ?? null,
    id: record.slug,
    recordedMinutes: status === "recorded" ? aggregate.approvedMinutes : null,
    returnReason: returned ? record.reviewFeedback : null,
    revision: 1,
    signedFile: fileOf(record.supportingFile),
    status,
    submittedAt: (record.submittedAt ?? record.createdAt).toISOString(),
  } satisfies WarSubmissionHistoryRow;
};

const listWarSubmissionsFor: (
  db: Database,
  input: { adviserId: string | null; reportId: string }
) => Promise<Result.Result<WarSubmissionHistoryRow[], RowDecodeError>> = async (
  db: Database,
  input: { adviserId: string | null; reportId: string }
) => {
  const placeWhereResult = await placeWhereFor(db, input.adviserId);

  if (Result.isFailure(placeWhereResult)) {
    return Result.fail(placeWhereResult.failure);
  }

  const placeWhere = placeWhereResult.success;

  const recordRow = await weeklyQuery(db)
    .where((report) =>
      and(
        report.slug.eq(input.reportId),
        placeWhere === null
          ? report.placement.some()
          : report.placement.some(placeWhere)
      )
    )
    .first();

  if (recordRow === null) {
    return Result.succeed([]);
  }

  const recordResult = decodeRowResult(
    weeklyRecordSchema,
    toWeeklySchemaRow(recordRow)
  );

  if (Result.isFailure(recordResult)) {
    return Result.fail(recordResult.failure);
  }

  const record = recordResult.success;

  if (record.status === "draft") {
    return Result.succeed([]);
  }

  const groupedResult = await aggregatesFor(db, [record.placement.id]);

  return groupedResult.pipe(
    Result.flatMap((grouped) => {
      const aggregate = weekAggregateOf(
        grouped.get(record.placement.id),
        record.weekStartDate,
        record.weekEndDate
      );

      return Result.succeed([toWarSubmissionRow(record, aggregate)]);
    })
  );
};

const listNarrativeHistoryFor: (
  db: Database,
  input: { adviserId: string | null; placementId: string }
) => Promise<Result.Result<NarrativeHistoryRow[], RowDecodeError>> = async (
  db: Database,
  input: { adviserId: string | null; placementId: string }
) => {
  const placeWhereResult = await placeWhereFor(db, input.adviserId);

  if (Result.isFailure(placeWhereResult)) {
    return Result.fail(placeWhereResult.failure);
  }

  const placeWhere = placeWhereResult.success;

  const recordRows = await narrativeQuery(db)
    .where((submission) =>
      and(
        submission.requirement.some((requirement) =>
          requirement.slug.like("narrative-report%")
        ),
        submission.placement.some((placement) =>
          and(
            placement.slug.eq(input.placementId),
            ...(placeWhere === null ? [] : [placeWhere(placement)])
          )
        )
      )
    )
    .all();

  const recordsResult = Result.all(
    recordRows.map((row) =>
      decodeRowResult(narrativeRecordSchema, toNarrativeSchemaRow(row))
    )
  );

  if (Result.isFailure(recordsResult)) {
    return Result.fail(recordsResult.failure);
  }

  const records = recordsResult.success;

  if (records.length === 0) {
    return Result.succeed([]);
  }

  const [first] = records;

  const minutesResult =
    first === undefined
      ? Result.succeed(0)
      : Result.map(
          await approvedMinutesByPlacement(db, [first.placement.id]),
          (byPlacement) =>
            first.placement.carryOverMinutes +
            (byPlacement.get(first.placement.id) ?? 0)
        );

  if (Result.isFailure(minutesResult)) {
    return Result.fail(minutesResult.failure);
  }

  const recordedMinutes = minutesResult.success;

  return Result.all(recordsInputToNarrative(recordRows, recordedMinutes));
};

const recordsInputToNarrative = (
  records: NarrativeRecord[],
  recordedMinutes: number
) => records.map((row) => toNarrative(row, recordedMinutes));

const listAdviserQueueFor: (
  db: Database,
  input: { adviserId: string; limit?: number }
) => Promise<Result.Result<AdviserQueueRead, RowDecodeError>> = async (
  db: Database,
  input: { adviserId: string; limit?: number }
) => {
  const parsed = toBigIntId(input.adviserId);

  if (parsed === null) {
    return Result.succeed({
      counts: { narratives: 0, war: 0 },
      narratives: [],
      war: [],
    });
  }

  const placementWhereResult = await adviserPlacementWhere(db, parsed);

  if (Result.isFailure(placementWhereResult)) {
    return Result.fail(placementWhereResult.failure);
  }

  const placementWhere = placementWhereResult.success;
  const limit = input.limit;

  const warWhere = (
    report: ModelAccessor<Contract, "WeeklyReport", "public">
  ) =>
    and(report.placement.some(placementWhere), report.status.eq("submitted"));

  const narrativeWhere = (
    submission: ModelAccessor<Contract, "DocumentSubmission", "public">
  ) =>
    and(
      submission.requirement.some((requirement) =>
        requirement.slug.like("narrative-report%")
      ),
      submission.placement.some(placementWhere),
      submission.status.in(["submitted", "under_review"])
    );

  const reportsQuery = weeklyQuery(db).where(warWhere);
  const narrativeRowsQuery = narrativeQuery(db)
    .orderBy((row) => row.submittedAt.asc({ nulls: "last" }))
    .where(narrativeWhere);

  const [warCountRow, reports, narrativeCountRow, narrativeRows] =
    await Promise.all([
      db.orm.public.WeeklyReport.where(warWhere).aggregate((aggregate) => ({
        total: aggregate.count(),
      })),
      (limit === undefined ? reportsQuery : reportsQuery.limit(limit)).all(),
      db.orm.public.DocumentSubmission.where(narrativeWhere).aggregate(
        (aggregate) => ({
          total: aggregate.count(),
        })
      ),
      (limit === undefined
        ? narrativeRowsQuery
        : narrativeRowsQuery.limit(limit)
      ).all(),
    ]);

  const narrativesResult = Result.all(
    narrativeRows.map((row) =>
      decodeRowResult(narrativeRecordSchema, toNarrativeSchemaRow(row))
    )
  );

  if (Result.isFailure(narrativesResult)) {
    return Result.fail(narrativesResult.failure);
  }

  const narrativeRecords = narrativesResult.success;
  const warResult = await toWarWeeks(db, reports);

  if (Result.isFailure(warResult)) {
    return Result.fail(warResult.failure);
  }

  const placementIds = [
    ...new Set(narrativeRecords.map((row) => row.placement.id)),
  ];

  const approvedResult = await approvedMinutesByPlacement(db, placementIds);

  if (Result.isFailure(approvedResult)) {
    return Result.fail(approvedResult.failure);
  }

  const approvedByPlacement = approvedResult.success;

  return Result.succeed({
    counts: {
      narratives: narrativeCountRow.total,
      war: warCountRow.total,
    },
    narratives: narrativeRecords.map((record) => {
      const [latest] = record.documentSubmissionVersions;

      return {
        decidedAt: record.reviewedAt?.toISOString() ?? null,
        id: record.slug,
        recordedMinutes:
          record.placement.carryOverMinutes +
          (approvedByPlacement.get(record.placement.id) ?? 0),
        returnReason: record.reviewFeedback,
        revision: latest?.versionNo ?? 0,
        signedFile: fileOf(latest?.file) ?? emptyFile,
        status: narrativeStatusToDomain(record.status),
        submittedAt: (record.submittedAt ?? record.createdAt).toISOString(),
        targetMinutes: record.placement.requiredHoursSnapshot * 60,
        companyName: record.placement.company.registeredName,
        placementId: record.placement.slug,
        studentName: record.placement.student.name,
      } satisfies NarrativeQueueRow;
    }),
    war: warResult.success,
  });
};

const buildPrismaPlacementReadsRepository = (db: Database) =>
  ({
    listAdviserPlacements: (input) =>
      dbResultCall(
        "read_adviser_placements",
        async () => await listAdviserPlacementsFor(db, input.adviserId)
      ),

    listAdviserSectionContexts: (input) =>
      dbResultCall(
        "read_section_courses",
        async () => await listAdviserSectionContextsFor(db, input.userId)
      ),

    listAdviserQueue: (input) =>
      dbResultCall(
        "read_adviser_queue",
        async () => await listAdviserQueueFor(db, input)
      ),

    listNarrativeHistory: (input) =>
      dbResultCall(
        "read_report_history",
        async () => await listNarrativeHistoryFor(db, input)
      ),

    listStudentSectionContexts: (input) =>
      dbResultCall(
        "read_section_courses",
        async () => await listStudentSectionContextsFor(db, input.userId)
      ),

    listWarSubmissions: (input) =>
      dbResultCall(
        "read_signed_revisions",
        async () => await listWarSubmissionsFor(db, input)
      ),

    listWarWeeks: (input) =>
      dbResultCall(
        "read_signed_weeks",
        async () => await listWarWeeksFor(db, input)
      ),

    readStudentPlacement: (input) =>
      dbResultCall(
        "read_placement",
        async () => await readStudentPlacementFor(db, input.userId)
      ),

    readWarWeek: (input) =>
      dbResultCall(
        "read_weekly_report",
        async () => await readWarWeekFor(db, input)
      ),
  }) satisfies PlacementReadsRepositoryContract;

export const createPrismaPlacementReadsRepository = () =>
  repositoryOnActiveDatabase(buildPrismaPlacementReadsRepository);
