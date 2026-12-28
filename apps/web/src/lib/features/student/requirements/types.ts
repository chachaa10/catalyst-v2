export type RequirementStage = "pre_deployment" | "during" | "completion";

export type RequirementStatusKey =
  | "missing"
  | "draft"
  | "submitted"
  | "under_review"
  | "needs_revision"
  | "rejected"
  | "approved"
  | "superseded"
  | "waived"
  | "not_yet_available";

export interface RequirementNextAction {
  href: string;
  label: string;
}

export interface RequirementHoursView {
  approvedMinutes: number;
  blockedReason: string | null;
  carryOverMinutes: number;
  gateOpen: boolean;
  officialMinutes: number;
  targetMinutes: number | null;
}

export interface RequirementFeedbackView {
  reviewedAt: string | null;
  reviewerName: string | null;
  text: string;
}

export interface RequirementVersionView {
  createdAt: string;
  documentId: string;
  fileName: string;
  href: string;
  isCurrent: boolean;
  notes: string | null;
  sizeBytes: number;
  versionNo: number;
}

export interface RequirementTemplateView {
  fileName: string;
  href: string;
  publishedAt: string;
  ready: boolean;
  sizeBytes: number;
  version: number;
}

export interface RequirementApprovedVersionView {
  documentId: string;
  fileName: string;
  sizeBytes: number;
  versionNo: number;
}

export interface RequirementListItemView {
  deadline: string | null;
  submissionMode: "physical" | "digital" | "both" | "either";
  hasTemplate: boolean;
  instructions: string | null;
  isRequired: boolean;
  late: boolean;
  locked: boolean;
  lockedReason: string | null;
  name: string;
  nextAction: RequirementNextAction | null;
  slug: string;
  statusKey: RequirementStatusKey;
  statusLabel: string;
  templateVersion: number | null;
}

export type InitialFolderKind =
  | "company_acceptance"
  | "memorandum_of_agreement"
  | "statement_of_co_responsibility"
  | "valid_ids"
  | "certificate_of_matriculation";

export interface InitialFolderItemView {
  feedback: string | null;
  kind: InitialFolderKind;
  label: string;
  replacementReady: boolean;
  requirementSlug: string | null;
  statusKey: RequirementStatusKey;
  statusLabel: string;
}

export interface InitialFolderView {
  blockedReasons: string[];
  canSubmitFolder: boolean;
  folderSummary: string;
  items: InitialFolderItemView[];
  missingLabels: string[];
  readyCount: number;
  total: number;
}

export interface RequirementGroupView {
  items: RequirementListItemView[];
  label: string;
  stage: RequirementStage;
}

export interface RequirementsListView {
  groups: RequirementGroupView[];
  hours: RequirementHoursView;
  initialFolder: InitialFolderView;
  placement: {
    companyName: string;
    slug: string;
    status: string;
  } | null;
}

export interface RequirementDetailView {
  acceptedMimeTypes: string[];
  allowedFormats: string[];
  allowedFormatsLabel: string;
  approvedVersion: RequirementApprovedVersionView | null;
  canRemove: boolean;
  canReplace: boolean;
  canSubmit: boolean;
  canUpload: boolean;
  currentVersion: RequirementVersionView | null;
  deadline: string | null;
  feedback: RequirementFeedbackView | null;
  instructions: string | null;
  isRequired: boolean;
  late: boolean;
  locked: boolean;
  lockedReason: string | null;
  maxSizeLabel: string;
  name: string;
  nextAction: RequirementNextAction | null;
  physicalReceivedAt: string | null;
  physicalReceivedByName: string | null;
  physicalReceivedNote: string | null;
  placement: {
    companyName: string;
    slug: string;
    status: string;
  } | null;
  replacementReady: boolean;
  scopeLabel: string | null;
  slug: string;
  stage: RequirementStage;
  stageLabel: string;
  status: string | null;
  submissionMode: "physical" | "digital" | "both" | "either";
  statusKey: RequirementStatusKey;
  statusLabel: string;
  submittedAt: string | null;
  template: RequirementTemplateView | null;
  templateLocked: boolean;
  templateLockedReason: string | null;
  templateVersions: RequirementTemplateView[];
  versions: RequirementVersionView[];
}

export interface RequirementUploadResult {
  fileName: string;
  slug: string;
  statusKey: RequirementStatusKey;
  statusLabel: string;
  versionNo: number;
}

export interface RequirementSubmitResult {
  fileName: string;
  isRevision: boolean;
  slug: string;
  statusLabel: string;
  submittedAt: string;
  versionNo: number;
}

export interface RequirementFolderSubmitResult {
  retainedApproved: string[];
  submitted: {
    label: string;
    slug: string;
  }[];
}

export interface RequirementRemoveResult {
  fileName: string;
  mode: "submission" | "version";
  removed: boolean;
  requirementName: string;
  requirementSlug: string;
  statusLabel: string;
}

export interface RequirementActionFailure {
  action: "folder" | "remove" | "submit" | "upload";
  error: string;
  fieldErrors: Record<string, string>;
}

export interface RequirementUploadActionSuccess {
  upload: RequirementUploadResult;
}

export interface RequirementSubmitActionSuccess {
  submission: RequirementSubmitResult;
}

export interface RequirementFolderActionSuccess {
  folder: RequirementFolderSubmitResult;
}

export type RequirementUploadActionData =
  | RequirementActionFailure
  | RequirementUploadActionSuccess
  | null;

export type RequirementDetailActionData =
  | RequirementActionFailure
  | RequirementSubmitActionSuccess
  | RequirementUploadActionSuccess
  | null;

export type RequirementListActionData =
  | RequirementActionFailure
  | RequirementFolderActionSuccess
  | null;
