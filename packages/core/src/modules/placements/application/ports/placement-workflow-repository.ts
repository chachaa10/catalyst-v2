import type {
  ClearanceDecision,
  ClearanceEvidenceKind,
  ClearanceStatus,
  ClearanceSubmissionDecision,
} from "@core/modules/placements/domain/lcc-workflow";
import type { PlacementOverview } from "@core/modules/placements/domain/placement-views";
import type { Actor } from "@core/shared/actor";
import type { AppError } from "@core/shared/errors";
import { Context } from "effect";
import type { Effect } from "effect";

export interface ClearanceEvidenceInput {
  documentId: string;
  kind: ClearanceEvidenceKind;
}

export interface OutsideHostInput {
  address: string;
  name: string;
}

export const folderDraftRoutes = ["portal", "outside"] as const;

export type FolderDraftRoute = (typeof folderDraftRoutes)[number];

export interface FolderDraftFileRow {
  documentId: string;
  fileName: string;
  kind: ClearanceEvidenceKind;
  sizeBytes: number;
}

export interface FolderDraftRow {
  files: FolderDraftFileRow[];
  outsideCompanyAddress: string | null;
  outsideCompanyName: string | null;
  route: FolderDraftRoute | null;
  savedAt: string;
}

export interface FolderDraftFiles {
  companyAcceptance: string | null;
  memorandum: string | null;
  statementOfCoResponsibility: string | null;
}

interface ClearanceEvidenceRow {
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

  revisions: ClearanceRevisionRow[];
  status: ClearanceStatus;
  studentName: string;
  submittedAt: string | null;
}

interface ClearanceRevisionRow {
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

export interface PlacementWorkflowRepositoryContract {
  readonly decideClearance: (input: {
    actor: Actor;
    clearanceId: string;
    decision: ClearanceDecision;
    endsAt: string | null;
    expectedRevision: number;
    reason: string;
    startsAt: string | null;
    supervisorName: string;
  }) => Effect.Effect<ClearanceDetail, AppError>;
  readonly deleteFolderDraft: (input: {
    actorId: string;
  }) => Effect.Effect<{ removed: boolean }, AppError>;
  readonly listClearances: (input: {
    actor: Actor;
    status?: ClearanceStatus;
  }) => Effect.Effect<ClearanceRow[], AppError>;
  readonly readFolderDraft: (input: {
    actorId: string;
  }) => Effect.Effect<FolderDraftRow | null, AppError>;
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
  readonly saveFolderDraft: (input: {
    actorId: string;
    files: FolderDraftFiles;
    outsideCompanyAddress: string | null;
    outsideCompanyName: string | null;
    route: FolderDraftRoute | null;
  }) => Effect.Effect<FolderDraftRow, AppError>;
}

export class PlacementWorkflowRepository extends Context.Service<
  PlacementWorkflowRepository,
  PlacementWorkflowRepositoryContract
>()("catalyst-v2/placements/PlacementWorkflowRepository") {}
