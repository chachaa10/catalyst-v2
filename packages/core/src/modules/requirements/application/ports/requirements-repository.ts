import type { ClearanceEvidenceKind } from "@core/modules/placements/placements.public";
import type {
  RequirementTemplateFileFact,
  RequirementUploadFileFact,
  StudentRequirementsFacts,
} from "@core/modules/requirements/domain/requirements-view";
import type { Actor } from "@core/shared/actor";
import type { AppError } from "@core/shared/errors";
import { Context } from "effect";
import type { Effect } from "effect";

export interface DiscardUploadRecordInput {
  actorId: string;
  fileSlug: string;
  requirementSlug: string;
}

export interface DiscardUploadRecordResult {
  removed: boolean;
}

export interface SaveRequirementDraftRecordInput {
  actorId: string;
  actorRole: string;
  fileSlug: string;
  notes: string | null;
  now: Date;
  placementSlug: string;
  requirementSlug: string;
}

export interface SaveRequirementDraftRecordResult {
  fileName: string;
  submissionSlug: string;
  versionNo: number;
}

export interface SubmitRequirementRecordInput {
  actorId: string;
  actorRole: string;
  now: Date;
  placementSlug: string;
  requirementSlug: string;
}

export interface SubmitRequirementRecordResult {
  fileName: string;
  submissionSlug: string;
  versionNo: number;
}

export interface SubmitRequirementFolderRecordInput {
  actorId: string;
  actorRole: string;
  items: readonly {
    label: string;
    requirementSlug: string;
  }[];
  now: Date;
  placementSlug: string;
}

export interface SubmitRequirementFolderRecordResult {
  submitted: {
    label: string;
    requirementSlug: string;
    versionNo: number;
  }[];
}

export interface RemoveRequirementDraftRecordInput {
  actorId: string;
  actorRole: string;
  now: Date;
  placementSlug: string;
  requirementSlug: string;
}

export interface RemoveRequirementDraftRecordResult {
  fileName: string;
  mode: "submission" | "version";
  requirementSlug: string;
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

export interface FolderClearanceState {
  latestDecision: "cleared" | "in_review" | "returned" | null;
  status: "pending" | "cleared";
  submittedAt: string | null;
}

export interface RequirementsRepositoryContract {
  readonly deleteFolderDraft: (input: {
    actorId: string;
  }) => Effect.Effect<{ removed: boolean }, AppError>;
  readonly discardUpload: (
    input: DiscardUploadRecordInput
  ) => Effect.Effect<DiscardUploadRecordResult, AppError>;
  readonly findRequirementTemplate: (input: {
    requirementSlug: string;
    versionNo: number;
  }) => Effect.Effect<RequirementTemplateFileFact | null, AppError>;
  readonly readFolderClearanceState: (input: {
    actor: Actor;
  }) => Effect.Effect<FolderClearanceState | null, AppError>;
  readonly readFolderDraft: (input: {
    actorId: string;
  }) => Effect.Effect<FolderDraftRow | null, AppError>;
  readonly readStudentRequirements: (input: {
    userId: string;
  }) => Effect.Effect<StudentRequirementsFacts, AppError>;
  readonly readUploadFile: (input: {
    fileSlug: string;
  }) => Effect.Effect<RequirementUploadFileFact | null, AppError>;
  readonly removeDraft: (
    input: RemoveRequirementDraftRecordInput
  ) => Effect.Effect<RemoveRequirementDraftRecordResult, AppError>;
  readonly saveDraft: (
    input: SaveRequirementDraftRecordInput
  ) => Effect.Effect<SaveRequirementDraftRecordResult, AppError>;
  readonly saveFolderDraft: (input: {
    actorId: string;
    files: FolderDraftFiles;
    outsideCompanyAddress: string | null;
    outsideCompanyName: string | null;
    route: FolderDraftRoute | null;
  }) => Effect.Effect<FolderDraftRow, AppError>;
  readonly submitFolder: (
    input: SubmitRequirementFolderRecordInput
  ) => Effect.Effect<SubmitRequirementFolderRecordResult, AppError>;
  readonly submitRequirement: (
    input: SubmitRequirementRecordInput
  ) => Effect.Effect<SubmitRequirementRecordResult, AppError>;
}

export class StudentRequirementsRepository extends Context.Service<
  StudentRequirementsRepository,
  RequirementsRepositoryContract
>()("catalyst-v2/requirements/StudentRequirementsRepository") {}
