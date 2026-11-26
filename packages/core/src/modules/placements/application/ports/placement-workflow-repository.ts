import { Context } from "effect";
import type { Effect } from "effect";

import type { Actor } from "../../../../shared/actor";
import type { AppError } from "../../../../shared/errors";
import type {
  ClearanceDecision,
  ClearanceEvidenceKind,
  ClearanceStatus,
  ClearanceSubmissionDecision,
  HoursProgress,
  NarrativeDecision,
  NarrativeStatus,
  WarDayInput,
  WarDecision,
  WarSubmissionStatus,
} from "../../domain/lcc-workflow";
import type { PlacementOverview } from "../../domain/placement-views";

export interface ClearanceEvidenceInput {
  documentId: string;
  kind: ClearanceEvidenceKind;
}

/** The outside host holds the paper details. It needs no company record. */
export interface OutsideHostInput {
  address: string;
  name: string;
}

export const folderDraftRoutes = ["portal", "outside"] as const;

export type FolderDraftRoute = (typeof folderDraftRoutes)[number];

/** One ready student file that waits in the draft. No file body passes here. */
export interface FolderDraftFileRow {
  documentId: string;
  fileName: string;
  kind: ClearanceEvidenceKind;
  sizeBytes: number;
}

/** The private partial work for one folder. It holds no decision. */
export interface FolderDraftRow {
  files: FolderDraftFileRow[];
  outsideCompanyAddress: string | null;
  outsideCompanyName: string | null;
  route: FolderDraftRoute | null;
  savedAt: string;
}

/** The file slots of a draft. A null slot holds no file. */
export interface FolderDraftFiles {
  companyAcceptance: string | null;
  memorandum: string | null;
  statementOfCoResponsibility: string | null;
}

export interface ClearanceEvidenceRow {
  documentId: string;
  fileName: string;
  kind: ClearanceEvidenceKind;
  sizeBytes: number;
}

export interface ClearanceRow {
  adviserName: string | null;
  applicationId: string | null;
  companyId: string | null;
  companyName: string;
  evidence: ClearanceEvidenceRow[];
  id: string;
  latestDecision: ClearanceSubmissionDecision | null;
  latestRevision: number | null;
  placementId: string | null;
  programCode: string | null;
  returnReason: string | null;
  /**
   * Every copy of the folder, oldest first. A returned folder keeps the copy
   * that holds the reason, so the student can read the earlier version.
   */
  revisions: ClearanceRevisionRow[];
  status: ClearanceStatus;
  studentName: string;
  submittedAt: string | null;
}

export interface ClearanceRevisionRow {
  decidedAt: string | null;
  decision: ClearanceSubmissionDecision;
  evidence: ClearanceEvidenceRow[];
  id: string;
  returnReason: string | null;
  revision: number;
  submittedAt: string;
}

export interface ClearanceDetail extends ClearanceRow {
  outsideCompanyAddress: string | null;
  outsideCompanyName: string | null;
  studentName: string;
}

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

export interface PlacementWorkflowRepositoryShape {
  readonly decideNarrative: (input: {
    actor: Actor;
    decision: NarrativeDecision;
    reason: string;
    submissionId: string;
  }) => Effect.Effect<NarrativeRow, AppError>;
  readonly deleteFolderDraft: (input: {
    actorId: string;
  }) => Effect.Effect<{ removed: boolean }, AppError>;
  readonly readFolderDraft: (input: {
    actorId: string;
  }) => Effect.Effect<FolderDraftRow | null, AppError>;
  readonly saveFolderDraft: (input: {
    actorId: string;
    files: FolderDraftFiles;
    outsideCompanyAddress: string | null;
    outsideCompanyName: string | null;
    route: FolderDraftRoute | null;
  }) => Effect.Effect<FolderDraftRow, AppError>;
  readonly decideWar: (input: {
    actor: Actor;
    decision: WarDecision;
    reason: string;
    recordedMinutes: number | null;
    submissionId: string;
  }) => Effect.Effect<WarSubmissionRow, AppError>;
  readonly deleteJournalEntry: (input: {
    actorId: string;
    entryId: string;
  }) => Effect.Effect<{ id: string }, AppError>;
  readonly deleteWarDraft: (input: {
    actorId: string;
    weekStart: string;
  }) => Effect.Effect<{ placementId: string }, AppError>;
  readonly getProgress: (input: {
    actor: Actor;
    placementId: string;
  }) => Effect.Effect<PlacementProgress | null, AppError>;
  readonly listClearances: (input: {
    actor: Actor;
    status?: ClearanceStatus;
  }) => Effect.Effect<ClearanceRow[], AppError>;
  readonly listJournal: (input: {
    actorId: string;
  }) => Effect.Effect<JournalRow[], AppError>;
  readonly listNarratives: (input: {
    actor: Actor;
  }) => Effect.Effect<NarrativeRow[], AppError>;
  readonly listWarQueue: (input: {
    actor: Actor;
  }) => Effect.Effect<WarQueueRow[], AppError>;
  readonly listWarReports: (input: {
    actorId: string;
  }) => Effect.Effect<WarReportRow[], AppError>;
  /**
   * Move the adviser of record on a live placement.
   * The placement keeps its id and its status. The audit row holds both
   * advisers and the reason.
   */
  readonly reassignAdviser: (input: {
    actorId: string;
    actorRole: string;
    adviserId: string;
    placementId: string;
    reason: string;
  }) => Effect.Effect<PlacementOverview, AppError>;
  readonly requestClearance: (input: {
    actorId: string;
    applicationId: string | null;
    evidence: readonly ClearanceEvidenceInput[];
    outsideHost: OutsideHostInput | null;
  }) => Effect.Effect<ClearanceDetail, AppError>;
  readonly saveJournalEntry: (input: {
    actorId: string;
    body: string;
    entryDate: string;
    entryId: string | null;
  }) => Effect.Effect<JournalRow, AppError>;
  readonly saveWarDraft: (input: {
    actorId: string;
    days: readonly WarDayInput[];
    department: string | null;
    supervisorContact: string | null;
    supervisorName: string | null;
    weekStart: string;
  }) => Effect.Effect<WarReportRow, AppError>;
  readonly submitNarrative: (input: {
    actorId: string;
    documentId: string;
    placementId: string;
  }) => Effect.Effect<NarrativeRow, AppError>;
  readonly submitSignedWar: (input: {
    actorId: string;
    contentSha256: string;
    documentId: string;
    weekStart: string;
  }) => Effect.Effect<WarSubmissionRow, AppError>;
  readonly decideClearance: (input: {
    actor: Actor;
    clearanceId: string;
    decision: ClearanceDecision;
    endsAt: string | null;
    expectedRevision: number | null;
    reason: string;
    startsAt: string | null;
    supervisorName: string;
  }) => Effect.Effect<ClearanceDetail, AppError>;
}

export class PlacementWorkflowRepository extends Context.Service<
  PlacementWorkflowRepository,
  PlacementWorkflowRepositoryShape
>()("catalyst-v2/placements/PlacementWorkflowRepository") {}
