import type { Database } from "@catalyst-v2/db";
import type {
  CompletionStatus,
  Prisma,
  VerificationStatus,
} from "@catalyst-v2/db/generated";
import { appendAuditRow } from "@core/modules/audit/audit.public";
import {
  adminNoticeEvent,
  adminNoticeTemplates,
} from "@core/modules/notifications/notifications.public";
import type {
  DataRequestDecisionInput,
  DataRequestInput,
  ReportingRepository as ReportingRepositoryService,
} from "@core/modules/reporting/application/ports/reporting-repository";
import type {
  ArchiveItem,
  ArchiveRecord,
} from "@core/modules/reporting/domain/archive";
import type { DataRequestStatus } from "@core/modules/reporting/domain/data-request";
import {
  dataRequestSchoolDayLimit,
  schoolDayKey,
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
import {
  AppError,
  conflictError,
  databaseError,
  notFoundError,
} from "@core/shared/errors";
import { DateTime, Effect } from "effect";

type Db = Database;

interface DateRange {
  readonly gte?: Date;
  readonly lte?: Date;
}

type ReportingRepositoryContract = Parameters<
  typeof ReportingRepositoryService.of
>[0];

const readArchivedPlacement = async (db: Db, id: string) => {
  const placement = await db.placement.findUnique({
    include: {
      company: { select: { name: true } },
      completion: { select: { formDocumentId: true } },
      evaluations: { select: { id: true } },
      profile: { select: { studentId: true } },
      program: { select: { code: true } },
      sectionCourse: {
        select: {
          practicumCourse: { select: { defaultHours: true } },
        },
      },
      term: { select: { code: true } },
      weeklyReports: { select: { documentId: true, id: true } },
    },
    where: { id },
  });

  if (!placement || !placement.archivedAt) {
    return null;
  }

  const documents = [
    placement.completion?.formDocumentId,
    ...placement.weeklyReports.map((report) => report.documentId),
  ].filter(Boolean).length;

  return {
    archivedAt: placement.archivedAt.toISOString(),
    children: [
      {
        label: "Evaluations",
        value: `${placement.evaluations.length} on file`,
      },
      {
        label: "Weekly reports",
        value: `${placement.weeklyReports.length} on file`,
      },
      { label: "Documents", value: `${documents} on file` },
    ],
    fields: [
      { label: "Student", value: placement.studentName },
      { label: "Student ID", value: placement.profile.studentId },
      { label: "Company", value: companyNameFor(placement) },
      {
        label: "Program",
        value: placement.program.code.toUpperCase(),
      },
      { label: "Term", value: placement.term.code.toUpperCase() },
      {
        label: "Period",
        value: `${isoDay(placement.startsAt)} to ${isoDay(placement.endsAt)}`,
      },
      {
        label: "Course hours",
        value: String(courseHoursFor(placement)),
      },
      { label: "Status", value: capitalise(placement.status) },
    ],
    id: placement.id,
    title: `${placement.studentName} at ${companyNameFor(placement)}`,
    type: "placement",
  } satisfies ArchiveRecord;
};

const readArchivedTerm = async (db: Db, id: string) => {
  const term = await db.term.findUnique({
    include: { _count: { select: { sections: true } } },
    where: { id },
  });

  if (!term || !term.archivedAt) {
    return null;
  }

  return {
    archivedAt: term.archivedAt.toISOString(),
    children: [{ label: "Sections", value: String(term._count.sections) }],
    fields: [
      { label: "Code", value: term.code.toUpperCase() },
      { label: "Name", value: term.name },
      {
        label: "Period",
        value: `${isoDay(term.startsAt)} to ${isoDay(term.endsAt)}`,
      },
      { label: "State", value: capitalise(term.state) },
    ],
    id: term.id,
    title: term.name,
    type: "term",
  } satisfies ArchiveRecord;
};

const readArchivedSection = async (db: Db, id: string) => {
  const section = await db.section.findUnique({
    include: {
      _count: { select: { sectionCourses: true } },
      program: { select: { code: true } },
      term: { select: { code: true } },
    },
    where: { id },
  });

  if (!section || !section.archivedAt) {
    return null;
  }

  return {
    archivedAt: section.archivedAt.toISOString(),
    children: [
      {
        label: "Section courses",
        value: String(section._count.sectionCourses),
      },
    ],
    fields: [
      { label: "Code", value: section.code },
      { label: "Program", value: section.program.code.toUpperCase() },
      { label: "Term", value: section.term.code.toUpperCase() },
      { label: "Year level", value: String(section.yearLevel) },
    ],
    id: section.id,
    title: section.code,
    type: "section",
  } satisfies ArchiveRecord;
};

const readArchivedSectionCourse = async (db: Db, id: string) => {
  const course = await db.sectionCourse.findUnique({
    include: {
      _count: { select: { placements: true } },
      practicumCourse: { select: { code: true, name: true } },
      section: { select: { code: true } },
    },
    where: { id },
  });

  if (!course || !course.archivedAt) {
    return null;
  }

  return {
    archivedAt: course.archivedAt.toISOString(),
    children: [
      {
        label: "Placements",
        value: String(course._count.placements),
      },
    ],
    fields: [
      { label: "Section", value: course.section.code },
      {
        label: "Course",
        value: `${course.practicumCourse.code} ${course.practicumCourse.name}`,
      },
    ],
    id: course.id,
    title: `${course.section.code} ${course.practicumCourse.code}`,
    type: "section_course",
  } satisfies ArchiveRecord;
};

const readArchivedAudit = async (db: Db, id: string) => {
  const event = await db.auditEvent.findUnique({
    where: { id },
  });

  if (!event || !event.archivedAt) {
    return null;
  }

  return {
    archivedAt: event.archivedAt.toISOString(),
    children: [],
    fields: [
      { label: "Action", value: event.action },
      {
        label: "Target",
        value: `${event.targetType} ${event.targetId ?? ""}`,
      },
      { label: "Outcome", value: capitalise(event.outcome) },
      { label: "Reason", value: event.reason ?? "No reason" },
      { label: "Time", value: event.createdAt.toISOString() },
    ],
    id: event.id,
    title: event.action,
    type: "audit",
  } satisfies ArchiveRecord;
};

const throwAppError: (error: AppError) => never = (error) => {
  const failure = new Error(error.message);

  Object.setPrototypeOf(failure, AppError.prototype);
  throw Object.assign(failure, error);
};

const hasValue = (value: string | null | undefined): value is string =>
  value !== null && value !== undefined;

const hasText = (value: string | null | undefined): value is string =>
  hasValue(value) && value.length > 0;

const optionalText: <T extends string>(
  value: T | null | undefined
) => T | undefined = (value) => (hasText(value) ? value : undefined);

const archivedWhere = (range: DateRange | undefined) =>
  range === undefined ? { not: null } : { not: null, ...range };

const includesType = (type: string, value: string) =>
  type === "all" || type === value;

const sectionWhere = (
  termId: string | null,
  programId: string | null | undefined
) => {
  const where: Prisma.SectionWhereInput = {};
  const sectionProgramId = optionalText(programId);
  const sectionTermId = optionalText(termId);

  if (sectionProgramId !== undefined) {
    where.programId = sectionProgramId;
  }

  if (sectionTermId !== undefined) {
    where.termId = sectionTermId;
  }

  return where;
};

const optionalVerificationStatus = (value: string | null | undefined) =>
  isVerificationStatus(value) ? value : undefined;

const dateFromMillis = (millis: number) =>
  DateTime.toDateUtc(DateTime.fromEpochSeconds(millis / 1000));

const isoFromMillis = (millis: number) => dateFromMillis(millis).toISOString();

const epochStart = dateFromMillis(0);

const isoDate = (value: Date | null | undefined) =>
  value ? value.toISOString() : null;

const isoDay = (value: Date | null | undefined) =>
  value ? value.toISOString().slice(0, 10) : null;

const fullName = (name: {
  extensionName?: string | null;
  firstName: string;
  lastName: string;
  middleName?: string | null;
}) =>
  [name.firstName, name.middleName, name.lastName, name.extensionName]
    .filter(Boolean)
    .join(" ");

const requestStudent = (request: {
  profile: {
    extensionName: string | null;
    firstName: string;
    lastName: string;
    middleName: string | null;
    studentId: string;
  } | null;
  requesterEmail: string | null;
}) =>
  request.profile
    ? {
        studentId: request.profile.studentId,
        studentName: fullName(request.profile),
      }
    : {
        studentId: null,
        studentName: request.requesterEmail ?? "Unknown requester",
      };

const companyNameFor = (placement: {
  company: { name: string } | null;
  companyName: string;
}) => placement.company?.name ?? placement.companyName;

const courseHoursFor = (placement: {
  courseHours: number | null;
  sectionCourse: { practicumCourse: { defaultHours: number } };
}) =>
  placement.courseHours ?? placement.sectionCourse.practicumCourse.defaultHours;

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

  let range: DateRange | undefined;

  if (gte !== undefined && lte !== undefined) {
    range = { gte, lte };
  } else if (gte !== undefined) {
    range = { gte };
  } else if (lte !== undefined) {
    range = { lte };
  }

  return range;
};

const monthLabel = (value: string) =>
  value.replaceAll("_", " ").replaceAll("-", " ");

const capitalise = (value: string) =>
  value.charAt(0).toUpperCase() + value.slice(1);

const verificationStatuses = [
  "approved",
  "closed_unapproved",
  "draft",
  "rejected",
  "submitted",
] as const satisfies readonly VerificationStatus[];

const verificationStatusStrings: readonly string[] = verificationStatuses;

const isVerificationStatus = (
  value: string | null | undefined
): value is VerificationStatus =>
  hasValue(value) && verificationStatusStrings.includes(value);

const completionStatuses = [
  "completed",
  "employer_confirmed",
  "pending",
] as const satisfies readonly CompletionStatus[];

const completionStatusStrings: readonly string[] = completionStatuses;

const isCompletionStatus = (
  value: string | null | undefined
): value is CompletionStatus =>
  hasValue(value) && completionStatusStrings.includes(value);

const termIdFor = async (
  db: Db,
  filter: { allTerms?: boolean; termId?: string | null }
) => {
  if (filter.allTerms === true) {
    return null;
  }

  if (hasText(filter.termId)) {
    return filter.termId;
  }

  const term = await db.term.findFirst({
    select: { id: true },
    where: { state: "active" },
  });

  return term?.id ?? null;
};

const termWindowFor = async (db: Db, termId: string | null) => {
  if (termId === null) {
    return null;
  }

  return await db.term.findUnique({
    select: { endsAt: true, startsAt: true },
    where: { id: termId },
  });
};

const overrideWhere = (window: { endsAt: Date; startsAt: Date } | null) => {
  const base = {
    action: { in: [...overrideActionKeys] },
    archivedAt: null,
    outcome: "done",
  };

  if (window !== null) {
    return { ...base, createdAt: { gte: window.startsAt, lte: window.endsAt } };
  }

  return base;
};

const holidayKeys = async (db: Db) => {
  const rows = await db.holiday.findMany({ select: { date: true } });

  return new Set(rows.map((row) => schoolDayKey(row.date)));
};

const activeTerm = async (db: Db) => {
  const term = await db.term.findFirst({ where: { state: "active" } });

  if (term === null) {
    return null;
  }

  return {
    code: term.code,
    endsAt: term.endsAt.toISOString(),
    id: term.id,
    name: term.name,
    startsAt: term.startsAt.toISOString(),
    state: term.state,
  };
};

const emptyTotals = () => ({
  active: 0,
  completed: 0,
  ended: 0,
  placements: 0,
  recordedMinutes: 0,
});

const readOjtAggregate = async (
  db: Db,
  filter: {
    programId: string | null;
    status: PlacementStatus | null;
    termId: string | null;
  }
) => {
  const where: Prisma.PlacementWhereInput = {};
  const programId = optionalText(filter.programId);
  const status = optionalText(filter.status);
  const termId = optionalText(filter.termId);

  if (programId !== undefined) {
    where.programId = programId;
  }

  if (status !== undefined) {
    where.status = status;
  }

  if (termId !== undefined) {
    where.termId = termId;
  }

  const placements = await db.placement.findMany({
    select: {
      program: { select: { code: true, id: true, ojtTargetMinutes: true } },
      status: true,
      term: { select: { code: true, id: true } },
      wars: {
        select: {
          submissions: {
            select: { recordedMinutes: true },
            where: { status: "recorded" },
          },
        },
      },
    },
    where,
  });

  const add = (totals: OjtStatusTotals, row: (typeof placements)[number]) => {
    totals.placements += 1;
    totals.recordedMinutes += row.wars.reduce(
      (sum, report) =>
        sum +
        report.submissions.reduce(
          (inner, submission) => inner + (submission.recordedMinutes ?? 0),
          0
        ),
      0
    );

    if (row.status === "completed") {
      totals.completed += 1;
    } else if (row.status === "ended") {
      totals.ended += 1;
    } else {
      totals.active += 1;
    }
  };

  const totals = emptyTotals();
  const programs = new Map<string, OjtProgramRow>();
  const terms = new Map<string, OjtTermRow>();

  for (const row of placements) {
    add(totals, row);

    const program = programs.get(row.program.id) ?? {
      ...emptyTotals(),
      programCode: row.program.code,
      programId: row.program.id,
      targetMinutes: row.program.ojtTargetMinutes,
    };

    add(program, row);
    programs.set(row.program.id, program);

    const term = terms.get(row.term.id) ?? {
      ...emptyTotals(),
      termCode: row.term.code,
      termId: row.term.id,
    };

    add(term, row);
    terms.set(row.term.id, term);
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

const verificationCaseWhere = (filter: ReportFilter, termId: string | null) => {
  const where: Prisma.VerificationCaseWhereInput = {};
  const auditorId = optionalText(filter.auditorId);
  const companyId = optionalText(filter.companyId);
  const caseProgramId = optionalText(filter.programId);
  const caseStatus = optionalVerificationStatus(filter.status);
  const caseTermId = optionalText(termId);

  if (auditorId !== undefined) {
    where.auditorId = auditorId;
  }

  if (companyId !== undefined) {
    where.companyId = companyId;
  }

  if (caseProgramId !== undefined) {
    where.programId = caseProgramId;
  }

  if (caseStatus !== undefined) {
    where.status = caseStatus;
  }

  if (caseTermId !== undefined) {
    where.termId = caseTermId;
  }

  return where;
};

const studentProgressWhere = (
  filter: ReportFilter,
  termId: string | null,
  range: DateRange | undefined
) => {
  const where: Prisma.PlacementWhereInput = {};
  const studentCompanyId = optionalText(filter.companyId);
  const studentProgramId = optionalText(filter.programId);
  const studentSectionCourseId = optionalText(filter.sectionCourseId);
  const studentTermId = optionalText(termId);

  if (studentCompanyId !== undefined) {
    where.companyId = studentCompanyId;
  }

  if (isCompletionStatus(filter.status)) {
    where.completion = { is: { status: filter.status } };
  }

  if (range !== undefined) {
    where.endsAt = range;
  }

  if (studentProgramId !== undefined) {
    where.programId = studentProgramId;
  }

  if (studentSectionCourseId !== undefined) {
    where.sectionCourseId = studentSectionCourseId;
  }

  if (studentTermId !== undefined) {
    where.termId = studentTermId;
  }

  return where;
};

export const createPrismaReportingRepository = (db: Db) => {
  const repository: ReportingRepositoryContract = {
    readOjtAggregate: (filter) =>
      Effect.tryPromise({
        catch: () => databaseError("Could not read the OJT totals."),
        try: async () => await readOjtAggregate(db, filter),
      }),
    archivePlacements: (input: { before: Date; now: Date }) =>
      Effect.tryPromise({
        catch: () => databaseError("Could not archive the placements."),
        try: async () =>
          await db.$transaction(async (tx) => {
            const placements = await tx.placement.findMany({
              select: { id: true },
              where: {
                archivedAt: null,
                endsAt: { lte: input.before },
                status: { in: ["completed", "ended"] },
              },
            });

            if (placements.length === 0) {
              return { documents: 0, placements: 0 };
            }

            const ids = placements.map((placement) => placement.id);

            const documents = await tx.document.updateMany({
              data: { archivedAt: input.now },
              where: {
                archivedAt: null,
                OR: [
                  { weeklyReport: { is: { placementId: { in: ids } } } },
                  { completionForm: { is: { placementId: { in: ids } } } },
                ],
              },
            });

            await tx.placement.updateMany({
              data: { archivedAt: input.now },
              where: { id: { in: ids } },
            });

            return {
              documents: documents.count,
              placements: placements.length,
            };
          }),
      }),

    decideDataRequest: (input: DataRequestDecisionInput) =>
      Effect.tryPromise({
        catch: (cause) =>
          cause instanceof AppError
            ? cause
            : databaseError("Could not decide the data request."),
        try: async () =>
          await db.$transaction(async (tx) => {
            const current = await tx.dataSubjectRequest.findUnique({
              where: { id: input.id },
            });

            if (!current) {
              throwAppError(notFoundError("Data request not found."));
            }

            if (current.status !== "submitted") {
              throwAppError(
                conflictError("The request already has a decision.")
              );
            }

            const request = await tx.dataSubjectRequest.update({
              data: {
                actionTaken: input.actionTaken,
                decidedAt: input.now,
                decidedById: input.actorId,
                decision: input.reason,
                status: input.decision,
              },
              include: { profile: true },
              where: { id: input.id },
            });

            await appendAuditRow(tx, {
              action: "data_request.decide",
              actorId: input.actorId,
              actorRole: input.actorRole,
              metadata: {
                actionTaken: input.actionTaken,
                decision: input.decision,
              },
              outcome: "done",
              reason: input.reason,
              targetId: input.id,
              targetType: "data_request",
            });
            const student = requestStudent(request);

            return {
              actionTaken: request.actionTaken,
              ageSchoolDays: 0,
              createdAt: request.createdAt.toISOString(),
              decidedAt: isoDate(request.decidedAt),
              decidedByName: null,
              decision: request.decision,
              details: request.details,
              id: request.id,
              overdue: false,
              profileId: request.profileId,
              status: request.status,
              studentId: student.studentId,
              studentName: student.studentName,
              type: request.type,
            };
          }),
      }),

    latestClosedTerm: Effect.tryPromise({
      catch: () => databaseError("Could not read the closed term."),
      try: async () => {
        const term = await db.term.findFirst({
          orderBy: { endsAt: "desc" },
          select: { endsAt: true },
          where: { state: "closed" },
        });

        return term ? { endsAt: term.endsAt.toISOString() } : null;
      },
    }),

    listAccreditationCompliance: (filter) =>
      Effect.tryPromise({
        catch: () => databaseError("Could not read the compliance report."),
        try: async () => {
          const termId = await termIdFor(db, filter);

          const where = verificationCaseWhere(filter, termId);

          const cases = await db.verificationCase.findMany({
            include: {
              accreditation: { select: { endsAt: true } },
              company: {
                select: {
                  name: true,
                  postings: { select: { programId: true, termId: true } },
                },
              },
              moa: { select: { endsAt: true } },
              program: { select: { code: true } },
              term: { select: { code: true } },
            },
            orderBy: { createdAt: "desc" },
            where,
          });

          const auditorIds = cases
            .map((item) => item.auditorId)
            .filter((id): id is string => Boolean(id));

          const auditors = await db.user.findMany({
            select: { id: true, name: true },
            where: { id: { in: [...new Set(auditorIds)] } },
          });

          const auditorNames = new Map(
            auditors.map((auditor) => [auditor.id, auditor.name])
          );

          const toLimit = endOfDay(filter.to);

          const rows = cases
            .filter(
              (item) =>
                toLimit === undefined ||
                (item.accreditation?.endsAt ?? epochStart) <= toLimit
            )
            .map((item) => ({
              accreditationEndsAt: isoDay(item.accreditation?.endsAt),
              auditor: hasValue(item.auditorId)
                ? (auditorNames.get(item.auditorId) ?? "Unassigned")
                : "Unassigned",
              caseStatus: item.status,
              company: item.company.name,
              moaEndsAt: isoDay(item.moa?.endsAt),
              postingCount: item.company.postings.filter(
                (posting) =>
                  posting.programId === item.programId &&
                  posting.termId === item.termId
              ).length,
              program: item.program.code.toUpperCase(),
              term: item.term.code.toUpperCase(),
            }));

          const [updatedAt] = cases
            .map((item) => item.updatedAt.getTime())
            .toSorted((a, b) => b - a);

          return {
            rowCount: rows.length,
            rows,
            updatedAt:
              updatedAt === undefined ? null : isoFromMillis(updatedAt),
          };
        },
      }),

    listAdviserWorkload: (filter) =>
      Effect.tryPromise({
        catch: () => databaseError("Could not read the workload report."),
        try: async () => {
          const termId = await termIdFor(db, filter);

          const placementWhere: Prisma.PlacementWhereInput = {};
          const placementTermId = optionalText(termId);

          if (placementTermId !== undefined) {
            placementWhere.termId = placementTermId;
          }

          const where: Prisma.SectionCourseWhereInput = {};
          const adviserId = optionalText(filter.adviserId);
          const sectionCourseId = optionalText(filter.sectionCourseId);

          if (adviserId !== undefined) {
            where.adviserId = adviserId;
          }

          if (sectionCourseId !== undefined) {
            where.id = sectionCourseId;
          }

          where.section = sectionWhere(termId, filter.programId);

          const sectionCourses = await db.sectionCourse.findMany({
            include: {
              enrollments: {
                select: { id: true },
                where: { status: "active" },
              },
              placements: {
                select: {
                  evaluations: { select: { status: true } },
                  status: true,
                  weeklyReports: {
                    select: { status: true, weekEnd: true },
                  },
                },
                where: placementWhere,
              },
              practicumCourse: { select: { code: true } },
              section: { select: { code: true } },
            },
            where,
          });

          const adviserIds = sectionCourses.map((course) => course.adviserId);

          const advisers = await db.user.findMany({
            select: { id: true, name: true },
            where: { id: { in: [...new Set(adviserIds)] } },
          });

          const adviserNames = new Map(
            advisers.map((adviser) => [adviser.id, adviser.name])
          );

          const rows = sectionCourses.map((course) => {
            const reports = course.placements.flatMap(
              (placement) => placement.weeklyReports
            );

            const pending = reports.filter(
              (report) => report.status === "submitted"
            );

            const [oldest] = pending
              .map((report) => report.weekEnd.getTime())
              .toSorted((a, b) => a - b);

            const evaluations = course.placements.flatMap(
              (placement) => placement.evaluations
            );

            return {
              adviser: adviserNames.get(course.adviserId) ?? "Unknown adviser",
              completedPlacements: course.placements.filter(
                (placement) => placement.status === "completed"
              ).length,
              oldestPendingReport:
                oldest === undefined ? null : isoFromMillis(oldest),
              pendingEvaluations: evaluations.filter(
                (evaluation) => evaluation.status !== "submitted"
              ).length,
              pendingReports: pending.length,
              sectionCourse: `${course.section.code} ${course.practicumCourse.code}`,
              students: course.enrollments.length,
            };
          });

          const [updatedAt] = sectionCourses
            .map((course) => course.updatedAt.getTime())
            .toSorted((a, b) => b - a);

          return {
            rowCount: rows.length,
            rows,
            updatedAt:
              updatedAt === undefined ? null : isoFromMillis(updatedAt),
          };
        },
      }),

    listArchive: (filter) =>
      Effect.tryPromise({
        catch: () => databaseError("Could not read the archive."),
        try: async () => {
          const range = dateRange(filter.from, filter.to);
          const type = filter.type ?? "all";
          const rows: ArchiveItem[] = [];

          if (includesType(type, "term")) {
            const terms = await db.term.findMany({
              orderBy: { archivedAt: "desc" },
              where: {
                archivedAt: archivedWhere(range),
              },
            });

            rows.push(
              ...terms.map((term) => ({
                archivedAt: term.archivedAt?.toISOString() ?? "",
                href: `/admin/terms/${term.id}`,
                id: term.id,
                subtitle: `${term.code.toUpperCase()} · ${capitalise(term.state)}`,
                title: term.name,
                type: "term" as const,
              }))
            );
          }

          if (includesType(type, "section")) {
            const sections = await db.section.findMany({
              include: {
                program: { select: { code: true } },
                term: { select: { code: true } },
              },
              orderBy: { archivedAt: "desc" },
              where: {
                archivedAt: archivedWhere(range),
              },
            });

            rows.push(
              ...sections.map((section) => ({
                archivedAt: section.archivedAt?.toISOString() ?? "",
                href: `/admin/sections/${section.id}`,
                id: section.id,
                subtitle: `${section.program.code.toUpperCase()} · ${section.term.code.toUpperCase()}`,
                title: section.code,
                type: "section" as const,
              }))
            );
          }

          if (includesType(type, "section_course")) {
            const courses = await db.sectionCourse.findMany({
              include: {
                practicumCourse: { select: { code: true } },
                section: { select: { code: true } },
              },
              orderBy: { archivedAt: "desc" },
              where: {
                archivedAt: archivedWhere(range),
              },
            });

            rows.push(
              ...courses.map((course) => ({
                archivedAt: course.archivedAt?.toISOString() ?? "",
                href: `/admin/section-courses/${course.id}`,
                id: course.id,
                subtitle: `${course.section.code} · ${course.practicumCourse.code}`,
                title: `${course.section.code} ${course.practicumCourse.code}`,
                type: "section_course" as const,
              }))
            );
          }

          if (includesType(type, "placement")) {
            const placements = await db.placement.findMany({
              include: {
                company: { select: { name: true } },
                profile: { select: { lastName: true, studentId: true } },
              },
              orderBy: { archivedAt: "desc" },
              where: {
                archivedAt: archivedWhere(range),
              },
            });

            rows.push(
              ...placements.map((placement) => ({
                archivedAt: placement.archivedAt?.toISOString() ?? "",
                href: `/admin/placements/${placement.id}`,
                id: placement.id,
                subtitle: `${placement.profile.studentId} · ${companyNameFor(placement)}`,
                title: placement.studentName,
                type: "placement" as const,
              }))
            );
          }

          if (includesType(type, "audit")) {
            const events = await db.auditEvent.findMany({
              orderBy: { archivedAt: "desc" },
              take: 500,
              where: {
                archivedAt: archivedWhere(range),
              },
            });

            rows.push(
              ...events.map((event) => ({
                archivedAt: event.archivedAt?.toISOString() ?? "",
                href: `/admin/audit?targetType=${encodeURIComponent(event.targetType)}&targetId=${encodeURIComponent(event.targetId ?? "")}`,
                id: event.id,
                subtitle: `${event.targetType} · ${event.outcome}`,
                title: event.action,
                type: "audit" as const,
              }))
            );
          }

          rows.sort((a, b) => b.archivedAt.localeCompare(a.archivedAt));

          return { rowCount: rows.length, rows };
        },
      }),

    listCompanyEngagement: (filter) =>
      Effect.tryPromise({
        catch: () => databaseError("Could not read the engagement report."),
        try: async () => {
          const termId = await termIdFor(db, filter);

          const engagementProgramId = optionalText(filter.programId);
          const engagementTermId = optionalText(termId);

          const placementWhere: Prisma.PlacementWhereInput = {};
          const postingWhere: Prisma.PostingWhereInput = {};

          if (engagementProgramId !== undefined) {
            placementWhere.programId = engagementProgramId;
            postingWhere.programId = engagementProgramId;
          }

          if (engagementTermId !== undefined) {
            placementWhere.termId = engagementTermId;
            postingWhere.termId = engagementTermId;
          }

          const where: Prisma.CompanyWhereInput = {};
          const companyId = optionalText(filter.companyId);

          if (companyId !== undefined) {
            where.id = companyId;
          }

          const companies = await db.company.findMany({
            include: {
              moas: {
                orderBy: { endsAt: "desc" },
                select: { endsAt: true },
                take: 1,
              },
              placements: {
                select: { status: true },
                where: placementWhere,
              },
              postings: {
                select: {
                  applications: {
                    select: { offers: { select: { id: true } } },
                  },
                  status: true,
                },
                where: postingWhere,
              },
              verificationCases: {
                orderBy: { createdAt: "desc" },
                select: { accreditation: { select: { status: true } } },
                take: 1,
              },
            },
            orderBy: { name: "asc" },
            where,
          });

          const toLimit = endOfDay(filter.to);

          const rows = companies
            .map((company) => {
              const applications = company.postings.flatMap(
                (posting) => posting.applications
              );

              return {
                accreditationStatus:
                  company.verificationCases[0]?.accreditation?.status ??
                  "pending",
                activePostings: company.postings.filter(
                  (posting) => posting.status === "published"
                ).length,
                applications: applications.length,
                company: company.name,
                completedStudents: company.placements.filter(
                  (placement) => placement.status === "completed"
                ).length,
                moaEndsAt: isoDay(company.moas[0]?.endsAt),
                offers: applications.flatMap(
                  (application) => application.offers
                ).length,
                placements: company.placements.length,
              };
            })
            .filter(
              (row) =>
                !hasText(filter.status) ||
                row.accreditationStatus === filter.status
            )
            .filter(
              (row) =>
                toLimit === undefined ||
                (row.moaEndsAt !== null && row.moaEndsAt !== undefined
                  ? dateFromMillis(Date.parse(row.moaEndsAt)) <= toLimit
                  : false)
            );

          const [updatedAt] = companies
            .map((company) => company.updatedAt.getTime())
            .toSorted((a, b) => b - a);

          return {
            rowCount: rows.length,
            rows,
            updatedAt:
              updatedAt === undefined ? null : isoFromMillis(updatedAt),
          };
        },
      }),

    listDataRequests: (input: {
      now: Date;
      status?: DataRequestStatus | null;
    }) =>
      Effect.tryPromise({
        catch: () => databaseError("Could not read the data requests."),
        try: async () => {
          const holidays = await holidayKeys(db);

          const where: Prisma.DataSubjectRequestWhereInput = {};

          if (input.status !== null && input.status !== undefined) {
            where.status = input.status;
          }

          const requests = await db.dataSubjectRequest.findMany({
            include: { profile: true },
            orderBy: { createdAt: "asc" },
            where,
          });

          const deciders = await db.user.findMany({
            select: { id: true, name: true },
            where: {
              id: {
                in: [
                  ...new Set(
                    requests
                      .map((request) => request.decidedById)
                      .filter((id): id is string => Boolean(id))
                  ),
                ],
              },
            },
          });

          const deciderNames = new Map(
            deciders.map((decider) => [decider.id, decider.name])
          );

          return requests.map((request) => {
            const ageEnd = request.decidedAt ?? input.now;
            const age = schoolDaysBetween(request.createdAt, ageEnd, holidays);
            const student = requestStudent(request);

            return {
              actionTaken: request.actionTaken,
              ageSchoolDays: age,
              createdAt: request.createdAt.toISOString(),
              decidedAt: isoDate(request.decidedAt),
              decidedByName: hasValue(request.decidedById)
                ? (deciderNames.get(request.decidedById) ?? null)
                : null,
              decision: request.decision,
              details: request.details,
              id: request.id,
              overdue:
                request.status === "submitted" &&
                age > dataRequestSchoolDayLimit,
              profileId: request.profileId,
              status: request.status,
              studentId: student.studentId,
              studentName: student.studentName,
              type: request.type,
            };
          });
        },
      }),

    listDataRequestsForActor: (input: { actorId: string; now: Date }) =>
      Effect.tryPromise({
        catch: () => databaseError("Could not read the data requests."),
        try: async () => {
          const profile = await db.studentProfile.findFirst({
            select: { id: true },
            where: { userId: input.actorId },
          });

          if (!profile) {
            return [];
          }

          const holidays = await holidayKeys(db);

          const requests = await db.dataSubjectRequest.findMany({
            include: { profile: true },
            orderBy: { createdAt: "desc" },
            where: { profileId: profile.id },
          });

          return requests.map((request) => {
            const age = schoolDaysBetween(
              request.createdAt,
              request.decidedAt ?? input.now,
              holidays
            );

            const student = requestStudent(request);

            return {
              actionTaken: request.actionTaken,
              ageSchoolDays: age,
              createdAt: request.createdAt.toISOString(),
              decidedAt: isoDate(request.decidedAt),
              decidedByName: null,
              decision: request.decision,
              details: request.details,
              id: request.id,
              overdue:
                request.status === "submitted" &&
                age > dataRequestSchoolDayLimit,
              profileId: request.profileId,
              status: request.status,
              studentId: student.studentId,
              studentName: student.studentName,
              type: request.type,
            };
          });
        },
      }),

    listStudentProgress: (filter) =>
      Effect.tryPromise({
        catch: () => databaseError("Could not read the progress report."),
        try: async () => {
          const termId = await termIdFor(db, filter);
          const range = dateRange(filter.from, filter.to);

          const where = studentProgressWhere(filter, termId, range);

          const placements = await db.placement.findMany({
            include: {
              company: { select: { name: true } },
              completion: { select: { status: true } },
              evaluations: { select: { evaluatorRole: true, status: true } },
              profile: {
                select: {
                  extensionName: true,
                  firstName: true,
                  lastName: true,
                  middleName: true,
                  studentId: true,
                },
              },
              program: { select: { code: true } },
              sectionCourse: {
                select: {
                  practicumCourse: {
                    select: { code: true, defaultHours: true },
                  },
                  section: { select: { code: true } },
                },
              },
              weeklyReports: {
                select: { approvedHours: true },
                where: { status: "approved" },
              },
            },
            orderBy: { startsAt: "desc" },
            where,
          });

          const rows = placements.map((placement) => {
            const approvedHours = placement.weeklyReports.reduce(
              (total, report) => total + report.approvedHours,
              0
            );

            const courseHours = courseHoursFor(placement);

            const submitted = placement.evaluations.filter(
              (evaluation) => evaluation.status === "submitted"
            );

            return {
              approvedHours,
              company: companyNameFor(placement),
              completionStatus: placement.completion?.status ?? "pending",
              courseHours,
              endsAt: placement.endsAt.toISOString(),
              evaluationSummary:
                submitted.length >= 2 ? "Submitted" : "Pending",
              program: placement.program.code.toUpperCase(),
              remainingHours: Math.max(courseHours - approvedHours, 0),
              sectionCourse: `${placement.sectionCourse.section.code} ${placement.sectionCourse.practicumCourse.code}`,
              startsAt: placement.startsAt.toISOString(),
              studentId: placement.profile.studentId,
              studentName: fullName(placement.profile),
            };
          });

          const [updatedAt] = placements
            .map((placement) => placement.updatedAt.getTime())
            .toSorted((a, b) => b - a);

          return {
            rowCount: rows.length,
            rows,
            updatedAt:
              updatedAt === undefined ? null : isoFromMillis(updatedAt),
          };
        },
      }),

    readAdminGlobal: (filter) =>
      Effect.tryPromise({
        catch: () => databaseError("Could not read the admin global report."),
        try: async () => {
          const termId = await termIdFor(db, filter);

          const placementWhere: Prisma.PlacementWhereInput = {};
          const globalProgramId = optionalText(filter.programId);
          const globalTermId = optionalText(termId);

          if (globalProgramId !== undefined) {
            placementWhere.programId = globalProgramId;
          }

          if (globalTermId !== undefined) {
            placementWhere.termId = globalTermId;
          }

          const [byProgram, byTerm, byCompanyStatus, byPlacementStatus] =
            await Promise.all([
              db.placement.groupBy({
                _count: { _all: true },
                by: ["programId"],
                where: placementWhere,
              }),
              db.placement.groupBy({
                _count: { _all: true },
                by: ["termId"],
                where: placementWhere,
              }),
              db.company.groupBy({ _count: { _all: true }, by: ["status"] }),
              db.placement.groupBy({
                _count: { _all: true },
                by: ["status"],
                where: placementWhere,
              }),
            ]);

          const [programs, terms, window, updated] = await Promise.all([
            db.program.findMany({
              select: { code: true, id: true },
              where: { id: { in: byProgram.map((row) => row.programId) } },
            }),
            db.term.findMany({
              select: { code: true, id: true },
              where: { id: { in: byTerm.map((row) => row.termId) } },
            }),
            termWindowFor(db, termId),
            db.placement.aggregate({
              _max: { updatedAt: true },
              where: placementWhere,
            }),
          ]);

          const programCodes = new Map(
            programs.map((program) => [program.id, program.code.toUpperCase()])
          );

          const termCodes = new Map(
            terms.map((term) => [term.id, term.code.toUpperCase()])
          );

          const openOverrides = await db.auditEvent.count({
            where: overrideWhere(window),
          });

          const total = byPlacementStatus.reduce(
            (sum, row) => sum + row._count._all,
            0
          );

          const completed =
            byPlacementStatus.find((row) => row.status === "completed")?._count
              ._all ?? 0;

          return {
            byCompanyStatus: byCompanyStatus.map((row) => ({
              label: capitalise(monthLabel(row.status)),
              value: row._count._all,
            })),
            byPlacementStatus: byPlacementStatus.map((row) => ({
              label: capitalise(row.status),
              value: row._count._all,
            })),
            byProgram: byProgram.map((row) => ({
              label: programCodes.get(row.programId) ?? "Unknown",
              value: row._count._all,
            })),
            byTerm: byTerm.map((row) => ({
              label: termCodes.get(row.termId) ?? "Unknown",
              value: row._count._all,
            })),
            completionRate:
              total === 0 ? 0 : Math.round((completed / total) * 100),
            openOverrides,
            updatedAt: isoDate(updated._max.updatedAt),
          };
        },
      }),

    readAdminQueue: (input: { now: Date }) =>
      Effect.tryPromise({
        catch: () => databaseError("Could not read the admin queue."),
        try: async () => {
          const term = await activeTerm(db);
          const near = dateFromMillis(input.now.getTime());
          near.setUTCDate(near.getUTCDate() + placementNearEndDays);

          const window = term
            ? {
                endsAt: dateFromMillis(Date.parse(term.endsAt)),
                startsAt: dateFromMillis(Date.parse(term.startsAt)),
              }
            : null;

          const [
            pendingCompanies,
            verificationCases,
            dataRequests,
            placementsNearEnd,
            openOverrides,
            failedNotices,
          ] = await Promise.all([
            db.company.count({ where: { status: "pending" } }),
            db.verificationCase.count({ where: { status: "submitted" } }),
            db.dataSubjectRequest.count({ where: { status: "submitted" } }),
            db.placement.count({
              where: {
                endsAt: { gte: input.now, lte: near },
                status: "active",
              },
            }),
            db.auditEvent.count({ where: overrideWhere(window) }),
            db.notification.count({ where: { status: "failed" } }),
          ]);

          return {
            counts: {
              dataRequests,
              failedNotices,
              openOverrides,
              pendingCompanies,
              placementsNearEnd,
              verificationCases,
            },
            term,
          };
        },
      }),

    readArchiveRecord: (input: { id: string; type: string }) =>
      Effect.tryPromise({
        catch: () => databaseError("Could not read the archived record."),
        try: async () => {
          switch (input.type) {
            case "placement": {
              return await readArchivedPlacement(db, input.id);
            }

            case "term": {
              return await readArchivedTerm(db, input.id);
            }

            case "section": {
              return await readArchivedSection(db, input.id);
            }

            case "section_course": {
              return await readArchivedSectionCourse(db, input.id);
            }

            case "audit": {
              return await readArchivedAudit(db, input.id);
            }

            default: {
              return null;
            }
          }
        },
      }),

    submitDataRequest: (input: DataRequestInput) =>
      Effect.tryPromise({
        catch: (cause) =>
          cause instanceof AppError
            ? cause
            : databaseError("Could not submit the data request."),
        try: async () =>
          await db.$transaction(async (tx) => {
            const profile = await tx.studentProfile.findFirst({
              where: { userId: input.actorId },
            });

            if (!profile) {
              throwAppError(notFoundError("Student record not found."));
            }

            const request = await tx.dataSubjectRequest.create({
              data: {
                details: input.details,
                profileId: profile.id,
                type: input.type,
              },
              include: { profile: true },
            });

            await appendAuditRow(tx, {
              action: "data_request.submit",
              actorId: input.actorId,
              actorRole: input.actorRole,
              outcome: "done",
              targetId: request.id,
              targetType: "data_request",
            });

            const admins = await tx.userRoleAssignment.findMany({
              select: { user: { select: { email: true, id: true } } },
              where: { role: "ADMIN", status: "ACTIVE" },
            });

            await Promise.all(
              admins.map(async (admin) => {
                const event = adminNoticeEvent({
                  recipient: { email: admin.user.email, userId: admin.user.id },
                  relatedId: request.id,
                  relatedType: "data_request",
                  template: adminNoticeTemplates.dataRequest,
                  variables: { studentId: profile.studentId },
                });

                return await tx.outboxEvent.create({
                  data: {
                    availableAt: input.now,
                    payload: { ...event.payload },
                    type: event.type,
                  },
                });
              })
            );

            return {
              actionTaken: request.actionTaken,
              ageSchoolDays: 0,
              createdAt: request.createdAt.toISOString(),
              decidedAt: null,
              decidedByName: null,
              decision: request.decision,
              details: request.details,
              id: request.id,
              overdue: false,
              profileId: request.profileId,
              status: request.status,
              studentId: profile.studentId,
              studentName: fullName(profile),
              type: request.type,
            };
          }),
      }),
  };

  return repository;
};
