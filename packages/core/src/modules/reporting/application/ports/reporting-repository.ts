import { Context } from "effect";
import type { Effect } from "effect";

import type { AppError } from "../../../../shared/errors";
import type {
  ArchiveFilter,
  ArchivePage,
  ArchiveRecord,
} from "../../domain/archive";
import type {
  DataRequestDecision,
  DataRequestRow,
  DataRequestStatus,
  DataRequestType,
} from "../../domain/data-request";
import type { AdminQueueCounts, AdminTerm } from "../../domain/home";
import type { OjtAggregate, PlacementStatus } from "../../domain/ojt-aggregate";
import type { ReportFilter } from "../../domain/reports";

export interface StudentProgressRow {
  approvedHours: number;
  company: string;
  completionStatus: string;
  courseHours: number;
  endsAt: string;
  evaluationSummary: string;
  program: string;
  remainingHours: number;
  sectionCourse: string;
  startsAt: string;
  studentId: string;
  studentName: string;
}

export interface CompanyEngagementRow {
  accreditationStatus: string;
  activePostings: number;
  applications: number;
  company: string;
  completedStudents: number;
  moaEndsAt: string | null;
  offers: number;
  placements: number;
}

export interface AdviserWorkloadRow {
  adviser: string;
  completedPlacements: number;
  oldestPendingReport: string | null;
  pendingEvaluations: number;
  pendingReports: number;
  sectionCourse: string;
  students: number;
}

export interface AccreditationComplianceRow {
  accreditationEndsAt: string | null;
  auditor: string;
  caseStatus: string;
  company: string;
  moaEndsAt: string | null;
  postingCount: number;
  program: string;
  term: string;
}

export interface CountRow {
  label: string;
  value: number;
}

export interface AdminGlobalReport {
  byCompanyStatus: CountRow[];
  byPlacementStatus: CountRow[];
  byProgram: CountRow[];
  byTerm: CountRow[];
  completionRate: number;
  openOverrides: number;
  updatedAt: string | null;
}

export interface ReportPage<Row> {
  rowCount: number;
  rows: Row[];
  updatedAt: string | null;
}

export interface AdminQueueSnapshot {
  counts: AdminQueueCounts;
  term: AdminTerm | null;
}

export interface DataRequestInput {
  actorId: string;
  actorRole: string;
  details: string;
  now: Date;
  type: DataRequestType;
}

export interface DataRequestDecisionInput {
  actionTaken: string;
  actorId: string;
  actorRole: string;
  decision: DataRequestDecision;
  id: string;
  now: Date;
  reason: string;
}

export interface ArchivePlacementResult {
  documents: number;
  placements: number;
}

/**
 * The reporting module owns this data access.
 * A use case calls the port. The persistence layer implements it.
 */
export interface ReportingRepositoryShape {
  /** The Admin totals. The query returns no individual record. */
  readonly readOjtAggregate: (filter: {
    programId: string | null;
    status: PlacementStatus | null;
    termId: string | null;
  }) => Effect.Effect<OjtAggregate, AppError>;
  readonly archivePlacements: (input: {
    before: Date;
    now: Date;
  }) => Effect.Effect<ArchivePlacementResult, AppError>;
  readonly decideDataRequest: (
    input: DataRequestDecisionInput
  ) => Effect.Effect<DataRequestRow, AppError>;
  readonly latestClosedTerm: () => Effect.Effect<
    { endsAt: string } | null,
    AppError
  >;
  readonly listAccreditationCompliance: (
    filter: ReportFilter
  ) => Effect.Effect<ReportPage<AccreditationComplianceRow>, AppError>;
  readonly listAdviserWorkload: (
    filter: ReportFilter
  ) => Effect.Effect<ReportPage<AdviserWorkloadRow>, AppError>;
  readonly listArchive: (
    filter: ArchiveFilter
  ) => Effect.Effect<ArchivePage, AppError>;
  readonly listCompanyEngagement: (
    filter: ReportFilter
  ) => Effect.Effect<ReportPage<CompanyEngagementRow>, AppError>;
  readonly listDataRequests: (input: {
    now: Date;
    status?: DataRequestStatus | null;
  }) => Effect.Effect<DataRequestRow[], AppError>;
  readonly listDataRequestsForActor: (input: {
    actorId: string;
    now: Date;
  }) => Effect.Effect<DataRequestRow[], AppError>;
  readonly listStudentProgress: (
    filter: ReportFilter
  ) => Effect.Effect<ReportPage<StudentProgressRow>, AppError>;
  readonly readAdminGlobal: (
    filter: ReportFilter
  ) => Effect.Effect<AdminGlobalReport, AppError>;
  readonly readAdminQueue: (input: {
    now: Date;
  }) => Effect.Effect<AdminQueueSnapshot, AppError>;
  readonly readArchiveRecord: (input: {
    id: string;
    type: string;
  }) => Effect.Effect<ArchiveRecord | null, AppError>;
  readonly submitDataRequest: (
    input: DataRequestInput
  ) => Effect.Effect<DataRequestRow, AppError>;
}

export class ReportingRepository extends Context.Service<
  ReportingRepository,
  ReportingRepositoryShape
>()("catalyst-v2/reporting/ReportingRepository") {}
