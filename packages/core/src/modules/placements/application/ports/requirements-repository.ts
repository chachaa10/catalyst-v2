import type {
  RequirementTemplateFileFact,
  RequirementUploadFileFact,
  StudentRequirementsFacts,
} from "@core/modules/placements/domain/requirements-view";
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

export interface RequirementsRepositoryContract {
  readonly discardUpload: (
    input: DiscardUploadRecordInput
  ) => Effect.Effect<DiscardUploadRecordResult, AppError>;
  readonly findRequirementTemplate: (input: {
    requirementSlug: string;
    versionNo: number;
  }) => Effect.Effect<RequirementTemplateFileFact | null, AppError>;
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
>()("catalyst-v2/placements/StudentRequirementsRepository") {}
