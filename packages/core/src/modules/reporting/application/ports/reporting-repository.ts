import type { ReportingError } from "@core/modules/reporting/application/reporting-errors";
import type {
  ArchiveFilter,
  ArchivePage,
  ArchiveRecord,
} from "@core/modules/reporting/domain/archive";
import type {
  DataRequestDecision,
  DataRequestRow,
  DataRequestStatus,
  DataRequestType,
} from "@core/modules/reporting/domain/data-request";
import type {
  AdminQueueCounts,
  AdminTerm,
} from "@core/modules/reporting/domain/home";
import type {
  OjtAggregate,
  PlacementStatus,
} from "@core/modules/reporting/domain/ojt-aggregate";
import type { ReportFilter } from "@core/modules/reporting/domain/reports";
import type { TransactionService } from "@core/shared/transaction";
import { Context } from "effect";
import type { Effect } from "effect";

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
  company_manager: string;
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

export interface ReportingRepositoryContract {
  readonly readOjtAggregate: (filter: {
    programId: string | null;
    status: PlacementStatus | null;
    termId: string | null;
  }) => Effect.Effect<OjtAggregate, ReportingError, TransactionService>;
  readonly archivePlacements: (input: {
    before: Date;
    now: Date;
  }) => Effect.Effect<
    ArchivePlacementResult,
    ReportingError,
    TransactionService
  >;
  readonly decideDataRequest: (
    input: DataRequestDecisionInput
  ) => Effect.Effect<DataRequestRow, ReportingError, TransactionService>;
  readonly latestClosedTerm: Effect.Effect<
    { endsAt: string } | null,
    ReportingError,
    TransactionService
  >;
  readonly listAccreditationCompliance: (
    filter: ReportFilter
  ) => Effect.Effect<
    ReportPage<AccreditationComplianceRow>,
    ReportingError,
    TransactionService
  >;
  readonly listAdviserWorkload: (
    filter: ReportFilter
  ) => Effect.Effect<
    ReportPage<AdviserWorkloadRow>,
    ReportingError,
    TransactionService
  >;
  readonly listArchive: (
    filter: ArchiveFilter
  ) => Effect.Effect<ArchivePage, ReportingError, TransactionService>;
  readonly listCompanyEngagement: (
    filter: ReportFilter
  ) => Effect.Effect<
    ReportPage<CompanyEngagementRow>,
    ReportingError,
    TransactionService
  >;
  readonly listDataRequests: (input: {
    now: Date;
    status?: DataRequestStatus | null;
  }) => Effect.Effect<DataRequestRow[], ReportingError, TransactionService>;
  readonly listDataRequestsForActor: (input: {
    actorId: string;
    now: Date;
  }) => Effect.Effect<DataRequestRow[], ReportingError, TransactionService>;
  readonly listStudentProgress: (
    filter: ReportFilter
  ) => Effect.Effect<
    ReportPage<StudentProgressRow>,
    ReportingError,
    TransactionService
  >;
  readonly readAdminGlobal: (
    filter: ReportFilter
  ) => Effect.Effect<AdminGlobalReport, ReportingError, TransactionService>;
  readonly readAdminQueue: (input: {
    now: Date;
  }) => Effect.Effect<AdminQueueSnapshot, ReportingError, TransactionService>;
  readonly readArchiveRecord: (input: {
    id: string;
    type: string;
  }) => Effect.Effect<ArchiveRecord | null, ReportingError, TransactionService>;
  readonly submitDataRequest: (
    input: DataRequestInput
  ) => Effect.Effect<DataRequestRow, ReportingError, TransactionService>;
}

export class ReportingRepository extends Context.Service<
  ReportingRepository,
  ReportingRepositoryContract
>()("catalyst-v2/reporting/ReportingRepository") {}
