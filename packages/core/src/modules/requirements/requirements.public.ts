export {
  RequirementsConflictError,
  RequirementsDatabaseError,
  RequirementsForbiddenError,
  RequirementsNotFoundError,
  RequirementsValidationError,
  isRequirementsError,
  requirementsConflictError,
  requirementsDatabaseError,
  requirementsErrorFromIdentity,
  requirementsForbiddenError,
  requirementsNotFoundError,
  requirementsValidationError,
} from "./application/requirements-errors";

export type {
  RequirementsConflictReason,
  RequirementsDatabaseReason,
  RequirementsError,
  RequirementsForbiddenReason,
  RequirementsNotFoundReason,
  RequirementsValidationReason,
} from "./application/requirements-errors";

export {
  deleteFolderDraft,
  readFolderDraft,
  saveFolderDraft,
} from "./application/folder-draft";

export type {
  FolderDraftHeldReason,
  FolderDraftRead,
} from "./application/folder-draft";

export {
  listStudentRequirements,
  readStudentRequirement,
} from "./application/requirements-read";

export { readInitialRequirementsClearance } from "./application/requirements-clearance";

export { PlacementCreditReader } from "./application/ports/placement-credit-reader";

export type {
  PlacementCreditReadInput,
  PlacementCreditSummaryFact,
} from "./application/ports/placement-credit-reader";

export { PlacementCreditRelease } from "./application/ports/placement-credit-release";

export type { PlacementCreditReleaseInput } from "./application/ports/placement-credit-release";

export {
  openRequirementTemplate,
  removeRequirementDraft,
  saveRequirementDraft,
  submitRequirement,
  submitRequirementFolder,
} from "./application/requirements-submit";

export type { DiscardRequirementUploadResult } from "./application/requirements-submit";

export { discardRequirementUpload } from "./application/requirements-submit";

export { StudentRequirementsRepository } from "./application/ports/requirements-repository";

export type {
  FolderDraftFileRow,
  FolderDraftFiles,
  FolderDraftRoute,
  FolderDraftRow,
  InitialRequirementsClearanceInput,
} from "./application/ports/requirements-repository";

export { folderDraftRoutes } from "./application/ports/requirements-repository";

export type {
  InitialFolderItemView,
  InitialFolderKind,
  InitialFolderView,
  RequirementApprovedVersionView,
  RequirementBlockedReason,
  RequirementBlockedReasonCode,
  RequirementBlockedReasonFacts,
  RequirementDetailView,
  RequirementFolderSummary,
  RequirementEnrollmentFacts,
  RequirementFeedbackView,
  RequirementFileProblemFacts,
  RequirementGroupView,
  RequirementHoursView,
  RequirementListItemView,
  RequirementNextAction,
  RequirementPlacementFacts,
  RequirementScopeFacts,
  RequirementStage,
  RequirementStatusKey,
  RequirementSubmissionFacts,
  RequirementTemplateFacts,
  RequirementTemplateFileFact,
  RequirementTemplateView,
  RequirementUploadFileFact,
  RequirementVersionView,
  RequirementsListView,
  StudentRequirementsFacts,
} from "./domain/requirements-view";

export {
  buildRequirementDetail,
  buildRequirementsList,
  deriveRequirementHours,
  isPefRequirement,
  requirementBlockedReasonCodes,
  requirementDateKey,
  requirementFileProblemFacts,
  requirementFormatProfile,
  requirementStageLabels,
  requirementStages,
  requirementStatusLabels,
  requirementStatuses,
} from "./domain/requirements-view";

export type { RequirementSubmissionMode } from "@core/shared/requirement-mode";

export {
  modeAllowsDigital,
  modeAllowsPhysical,
  modeRequiresDigital,
  modeRequiresPhysical,
  requirementSubmissionModeLabels,
  requirementSubmissionModeOf,
  requirementSubmissionModes,
  submissionRequirementSatisfied,
} from "@core/shared/requirement-mode";

export {
  discardRequirementUploadSchema,
  requirementDocumentIdSchema,
  requirementSlugFormSchema,
  requirementSlugSchema,
  requirementSubmissionModeSchema,
  requirementTemplateParamsSchema,
  requirementVersionSchema,
  saveRequirementDraftFormSchema,
} from "./requirements.contract";

export type {
  DiscardRequirementUploadForm,
  RequirementSlugForm,
  RequirementTemplateParams,
  SaveRequirementDraftForm,
} from "./requirements.contract";

export {
  configureRequirementSubmissionMode,
  listAdviserRequirements,
  recordRequirementPhysicalReceipt,
  reviewRequirementSubmission,
} from "./application/requirements-review";
