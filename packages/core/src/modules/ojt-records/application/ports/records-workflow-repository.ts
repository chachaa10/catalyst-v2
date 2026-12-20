import type { OjtRecordsError } from "@core/modules/ojt-records/application/ojt-records-errors";
import type {
  HoursProgress,
  NarrativeDecision,
  NarrativeStatus,
  WarDayInput,
  WarDecision,
  WarSubmissionStatus,
} from "@core/modules/ojt-records/domain/records-workflow";
import type { Actor } from "@core/shared/actor";
import { Context } from "effect";
import type { Effect } from "effect";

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
  recordedMinutes: number | null;
  reportId: string;
  returnReason: string | null;
  revision: number;
  status: WarSubmissionStatus;
  studentName: string;
  submittedAt: string;
  weekStart: string;
}

export interface WarQueueRow extends WarSubmissionRow {
  placementId: string;
}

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

export interface PlacementProgress {
  completionStatus: string | null;
  hours: HoursProgress;
  placementId: string;
  studentName: string;
  weeklyMinutes: number;
}

export interface RecordsWorkflowRepositoryContract {
  readonly decideNarrative: (input: {
    actor: Actor;
    decision: NarrativeDecision;
    reason: string;
    submissionId: string;
  }) => Effect.Effect<NarrativeRow, OjtRecordsError>;
  readonly decideWar: (input: {
    actor: Actor;
    decision: WarDecision;
    reason: string;
    recordedMinutes: number | null;
    submissionId: string;
  }) => Effect.Effect<WarSubmissionRow, OjtRecordsError>;
  readonly deleteJournalEntry: (input: {
    actorId: string;
    entryId: string;
  }) => Effect.Effect<{ id: string }, OjtRecordsError>;
  readonly deleteWarDraft: (input: {
    actorId: string;
    weekStart: string;
  }) => Effect.Effect<{ placementId: string }, OjtRecordsError>;
  readonly getProgress: (input: {
    actor: Actor;
    placementId: string;
  }) => Effect.Effect<PlacementProgress | null, OjtRecordsError>;
  readonly listJournal: (input: {
    actorId: string;
  }) => Effect.Effect<JournalRow[], OjtRecordsError>;
  readonly listNarratives: (input: {
    actor: Actor;
  }) => Effect.Effect<NarrativeRow[], OjtRecordsError>;
  readonly listWarQueue: (input: {
    actor: Actor;
  }) => Effect.Effect<WarQueueRow[], OjtRecordsError>;
  readonly listWarReports: (input: {
    actorId: string;
  }) => Effect.Effect<WarReportRow[], OjtRecordsError>;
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
  }) => Effect.Effect<WarReportRow, OjtRecordsError>;
  readonly submitNarrative: (input: {
    actorId: string;
    documentId: string;
    placementId: string;
  }) => Effect.Effect<NarrativeRow, OjtRecordsError>;
  readonly submitSignedWar: (input: {
    actorId: string;
    contentSha256: string;
    documentId: string;
    weekStart: string;
  }) => Effect.Effect<WarSubmissionRow, OjtRecordsError>;
}

export class RecordsWorkflowRepository extends Context.Service<
  RecordsWorkflowRepository,
  RecordsWorkflowRepositoryContract
>()("catalyst-v2/ojt-records/RecordsWorkflowRepository") {}
