import type { OjtRecordsError } from "@core/modules/ojt-records/application/ojt-records-errors";
import type {
  HoursProgress,
  NarrativeDecision,
  NarrativeStatus,
  WarDayInput,
  WarDecision,
  WarSubmissionStatus,
} from "@core/modules/ojt-records/domain/records-workflow";
import type { StudentRequirementsRepository } from "@core/modules/requirements/requirements.public";
import type { Actor } from "@core/shared/actor";
import { Context } from "effect";
import type { Effect } from "effect";

import type {
  RecordedAuditEvents,
  RecordedNoticeEvents,
} from "./recorded-events";
import type { WorkRecordsRepository } from "./work-records-repository";

export interface JournalRow {
  body: string;
  entryDate: string;
  id: string;
  updatedAt: string;
}

export interface WarDayRow extends WarDayInput {
  id: string;
}

export interface WarReportRow {
  days: WarDayRow[];
  draftUpdatedAt: string | null;
  weekEnd: string;
  weekNumber: number;
  weekStart: string;
  weeklyMinutes: number;
}

export interface WarSubmissionRow {
  contentSha256: string;
  decidedAt: string | null;
  documentId: string;
  id: string;
  placementId: string;
  recordedMinutes: number | null;
  reportId: string;
  returnReason: string | null;
  revision: number;
  status: WarSubmissionStatus;
  studentName: string;
  submittedAt: string;
  weekNumber: number;
  weekStart: string;
}

export type WarQueueRow = WarSubmissionRow;

export interface NarrativeRow {
  decidedAt: string | null;
  documentId: string;
  id: string;
  recordedMinutes: number | null;
  returnReason: string | null;
  revision: number;
  status: NarrativeStatus;
  submittedAt: string;
  targetMinutes: number | null;
}

export interface NarrativeDecisionOutcome
  extends RecordedAuditEvents, RecordedNoticeEvents {
  readonly narrative: NarrativeRow;
}

export interface WarDecisionOutcome
  extends RecordedAuditEvents, RecordedNoticeEvents {
  readonly report: WarSubmissionRow;
}

export interface WarDraftOutcome extends RecordedAuditEvents {
  readonly report: WarReportRow;
}

export interface WarSubmitOutcome extends RecordedAuditEvents {
  readonly report: WarSubmissionRow;
}

export interface NarrativeSubmitOutcome
  extends RecordedAuditEvents, RecordedNoticeEvents {
  readonly narrative: NarrativeRow;
}

export interface WorkflowDeleteOutcome extends RecordedAuditEvents {
  readonly id: string;
}

export interface WarDraftDeleteOutcome extends RecordedAuditEvents {
  readonly placementId: string;
}

export interface PlacementProgress {
  completionStatus: string | null;
  hours: HoursProgress;
  officialMinutes: number;
  pefThresholdMinutes: number | null;
  pefUnlocked: boolean;
  placementId: string;
  studentName: string;
  weeklyMinutes: number;
}

export interface NarrativeReview {
  historyPage: number;
  hasOlder: boolean;
  mode: string;
  active: boolean;
  student: string;
  physicalRevision: number;
  needsRedelivery: boolean;
  recordedAt: string | null;
  approvedAt: string | null;
  precheckedAt: string | null;
  pending: boolean;
  returned: boolean;
  submissionId: string | null;
  revision: number;
  files: {
    documentId: string;
    fileName: string;
    revision: number;
    submittedAt: string;
  }[];
  history: {
    action: string;
    feedback: string | null;
    revision: number | null;
    reviewedAt: string;
  }[];
}

export type NarrativeReviewAction =
  | "disabled"
  | "optional"
  | "required"
  | "record"
  | "approve"
  | "revise";

export interface RecordsWorkflowRepositoryContract {
  readonly readNarrativeReview: (input: {
    historyPage?: number;
    documentId?: string;
    actor: Actor;
    placementId: string;
    lock: boolean;
  }) => Effect.Effect<NarrativeReview | null, OjtRecordsError>;
  readonly updateNarrativeReview: (input: {
    actor: Actor;
    placementId: string;
    action: NarrativeReviewAction;
    feedback: string;
    now: Date;
    revision: number;
  }) => Effect.Effect<RecordedNoticeEvents, OjtRecordsError>;
  readonly decideNarrative: (input: {
    actor: Actor;
    decision: NarrativeDecision;
    reason: string;
    submissionId: string;
  }) => Effect.Effect<NarrativeDecisionOutcome, OjtRecordsError>;
  readonly decideWar: (input: {
    actor: Actor;
    decision: WarDecision;
    reason: string;
    recordedMinutes: number | null;
    submissionId: string;
  }) => Effect.Effect<WarDecisionOutcome, OjtRecordsError>;
  readonly deleteJournalEntry: (input: {
    actorId: string;
    entryId: string;
  }) => Effect.Effect<WorkflowDeleteOutcome, OjtRecordsError>;
  readonly deleteWarDraft: (input: {
    actorId: string;
    weekStart: string;
  }) => Effect.Effect<WarDraftDeleteOutcome, OjtRecordsError>;
  readonly getProgress: (input: {
    actor: Actor;
    placementId: string;
  }) => Effect.Effect<
    PlacementProgress | null,
    OjtRecordsError,
    StudentRequirementsRepository | WorkRecordsRepository
  >;
  readonly listJournal: (input: {
    actorId: string;
  }) => Effect.Effect<JournalRow[], OjtRecordsError>;
  readonly listNarratives: (input: {
    actor: Actor;
  }) => Effect.Effect<NarrativeRow[], OjtRecordsError>;
  readonly listWarQueue: (input: {
    actor: Actor;
    limit?: number;
    offset?: number;
  }) => Effect.Effect<WarQueueRow[], OjtRecordsError>;
  readonly listWarReports: (input: {
    actorId: string;
  }) => Effect.Effect<WarReportRow[], OjtRecordsError>;
  readonly warPlacementSlug: (
    slug: string
  ) => Effect.Effect<string | null, OjtRecordsError>;
  readonly reopenWar: (input: {
    actor: Actor;
    reason: string;
    submissionId: string;
  }) => Effect.Effect<WarDecisionOutcome, OjtRecordsError>;
  readonly saveJournalEntry: (input: {
    actorId: string;
    body: string;
    entryDate: string;
    entryId: string | null;
  }) => Effect.Effect<JournalRow, OjtRecordsError>;
  readonly saveWarDraft: (input: {
    actorId: string;
    days: readonly WarDayInput[];
    department: string | null;
    supervisorContact: string | null;
    supervisorName: string | null;
    weekStart: string;
  }) => Effect.Effect<WarDraftOutcome, OjtRecordsError>;
  readonly readNarrativeFiles: (input: {
    actorId: string;
    placementId: string;
  }) => Effect.Effect<
    {
      draft: { documentId: string; fileName: string } | null;

      editable: boolean;
    } | null,
    OjtRecordsError
  >;
  readonly saveNarrativeDraft: (input: {
    fileSlug: string;
    actorId: string;
    placementId: string;
  }) => Effect.Effect<string | null, OjtRecordsError>;
  readonly submitNarrative: (input: {
    officialMinutes: number;
    actorId: string;
    documentId: string;
    placementId: string;
  }) => Effect.Effect<NarrativeSubmitOutcome, OjtRecordsError>;
  readonly submitSignedWar: (input: {
    actorId: string;
    contentSha256: string;
    documentId: string;
    weekStart: string;
  }) => Effect.Effect<WarSubmitOutcome, OjtRecordsError>;
}

export class RecordsWorkflowRepository extends Context.Service<
  RecordsWorkflowRepository,
  RecordsWorkflowRepositoryContract
>()("catalyst-v2/ojt-records/RecordsWorkflowRepository") {}
