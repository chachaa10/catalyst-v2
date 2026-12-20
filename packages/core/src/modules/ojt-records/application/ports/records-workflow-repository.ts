import type {
  HoursProgress,
  NarrativeDecision,
  NarrativeStatus,
  WarDayInput,
  WarDecision,
  WarSubmissionStatus,
} from "@core/modules/ojt-records/domain/records-workflow";
import type { Actor } from "@core/shared/actor";
import type { TransactionService } from "@core/shared/transaction";
import { Context } from "effect";
import type { Effect } from "effect";

import type { OjtRecordsError } from "../ojt-records-errors";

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
  }) => Effect.Effect<NarrativeRow, OjtRecordsError, TransactionService>;
  readonly decideWar: (input: {
    actor: Actor;
    decision: WarDecision;
    reason: string;
    recordedMinutes: number | null;
    submissionId: string;
  }) => Effect.Effect<WarSubmissionRow, OjtRecordsError, TransactionService>;
  readonly deleteJournalEntry: (input: {
    actorId: string;
    entryId: string;
  }) => Effect.Effect<{ id: string }, OjtRecordsError, TransactionService>;
  readonly deleteWarDraft: (input: {
    actorId: string;
    weekStart: string;
  }) => Effect.Effect<
    { placementId: string },
    OjtRecordsError,
    TransactionService
  >;
  readonly getProgress: (input: {
    actor: Actor;
    placementId: string;
  }) => Effect.Effect<
    PlacementProgress | null,
    OjtRecordsError,
    TransactionService
  >;
  readonly listJournal: (input: {
    actorId: string;
  }) => Effect.Effect<JournalRow[], OjtRecordsError, TransactionService>;
  readonly listNarratives: (input: {
    actor: Actor;
  }) => Effect.Effect<NarrativeRow[], OjtRecordsError, TransactionService>;
  readonly listWarQueue: (input: {
    actor: Actor;
  }) => Effect.Effect<WarQueueRow[], OjtRecordsError, TransactionService>;
  readonly listWarReports: (input: {
    actorId: string;
  }) => Effect.Effect<WarReportRow[], OjtRecordsError, TransactionService>;
  readonly saveJournalEntry: (input: {
    actorId: string;
    body: string;
    entryDate: string;
    entryId: string | null;
  }) => Effect.Effect<JournalRow, OjtRecordsError, TransactionService>;
  readonly saveWarDraft: (input: {
    actorId: string;
    days: readonly WarDayInput[];
    department: string | null;
    supervisorContact: string | null;
    supervisorName: string | null;
    weekStart: string;
  }) => Effect.Effect<WarReportRow, OjtRecordsError, TransactionService>;
  readonly submitNarrative: (input: {
    actorId: string;
    documentId: string;
    placementId: string;
  }) => Effect.Effect<NarrativeRow, OjtRecordsError, TransactionService>;
  readonly submitSignedWar: (input: {
    actorId: string;
    contentSha256: string;
    documentId: string;
    weekStart: string;
  }) => Effect.Effect<WarSubmissionRow, OjtRecordsError, TransactionService>;
}

export class RecordsWorkflowRepository extends Context.Service<
  RecordsWorkflowRepository,
  RecordsWorkflowRepositoryContract
>()("catalyst-v2/ojt-records/RecordsWorkflowRepository") {}
