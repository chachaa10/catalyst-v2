import type { AuditInput } from "@core/modules/audit/audit.public";
import type { AdminNoticeInput } from "@core/modules/notifications/notifications.public";
import type { ReportingError } from "@core/modules/reporting/application/reporting-errors";
import type {
  ArchiveFilter,
  ArchiveRestore,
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
  programs: string[];
  activations: string[];
  cohort: {
    enrolled: number;
    withPlacement: number;
    deployed: number;
    completed: number;
  } | null;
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

export type ReportingNoticeEvent = AdminNoticeInput & {
  readonly availableAt: Date;
};

export interface SubmitDataRequestOutcome {
  readonly auditEvents: readonly AuditInput[];
  readonly dataRequest: DataRequestRow;
  readonly noticeEvents: readonly ReportingNoticeEvent[];
}

export interface DecideDataRequestOutcome {
  readonly auditEvents: readonly AuditInput[];
  readonly dataRequest: DataRequestRow;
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
  }) => Effect.Effect<OjtAggregate, ReportingError>;
  readonly archivePlacements: (input: {
    before: Date;
    now: Date;
  }) => Effect.Effect<ArchivePlacementResult, ReportingError>;
  readonly decideDataRequest: (
    input: DataRequestDecisionInput
  ) => Effect.Effect<DecideDataRequestOutcome, ReportingError>;
  readonly latestClosedTerm: Effect.Effect<
    { endsAt: string } | null,
    ReportingError
  >;
  readonly listAccreditationCompliance: (
    filter: ReportFilter
  ) => Effect.Effect<ReportPage<AccreditationComplianceRow>, ReportingError>;
  readonly listAdviserWorkload: (
    filter: ReportFilter
  ) => Effect.Effect<ReportPage<AdviserWorkloadRow>, ReportingError>;
  readonly restoreArchive: (
    input: ArchiveRestore
  ) => Effect.Effect<AuditInput | null, ReportingError>;
  readonly listArchive: (
    filter: ArchiveFilter
  ) => Effect.Effect<ArchivePage, ReportingError>;
  readonly listCompanyEngagement: (
    filter: ReportFilter
  ) => Effect.Effect<ReportPage<CompanyEngagementRow>, ReportingError>;
  readonly listDataRequests: (input: {
    now: Date;
    status?: DataRequestStatus | null;
  }) => Effect.Effect<DataRequestRow[], ReportingError>;
  readonly listDataRequestsForActor: (input: {
    actorId: string;
    now: Date;
  }) => Effect.Effect<DataRequestRow[], ReportingError>;
  readonly listStudentProgress: (
    filter: ReportFilter
  ) => Effect.Effect<ReportPage<StudentProgressRow>, ReportingError>;
  readonly readAdminGlobal: (
    filter: ReportFilter
  ) => Effect.Effect<AdminGlobalReport, ReportingError>;
  readonly readAdminQueue: (input: {
    now: Date;
  }) => Effect.Effect<AdminQueueSnapshot, ReportingError>;
  readonly readArchiveRecord: (input: {
    id: string;
    type: string;
  }) => Effect.Effect<ArchiveRecord | null, ReportingError>;
  readonly submitDataRequest: (
    input: DataRequestInput
  ) => Effect.Effect<SubmitDataRequestOutcome, ReportingError>;
}

export class ReportingRepository extends Context.Service<
  ReportingRepository,
  ReportingRepositoryContract
>()("catalyst-v2/reporting/ReportingRepository") {}
