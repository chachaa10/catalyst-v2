import type {
  InitialFolderItemView as CoreInitialFolderItemView,
  InitialFolderKind as CoreInitialFolderKind,
  InitialFolderView as CoreInitialFolderView,
  RequirementApprovedVersionView as CoreRequirementApprovedVersionView,
  RequirementDetailView as CoreRequirementDetailView,
  RequirementFeedbackView as CoreRequirementFeedbackView,
  RequirementGroupView as CoreRequirementGroupView,
  RequirementHoursView as CoreRequirementHoursView,
  RequirementListItemView as CoreRequirementListItemView,
  RequirementNextAction as CoreRequirementNextAction,
  RequirementStage as CoreRequirementStage,
  RequirementStatusKey as CoreRequirementStatusKey,
  RequirementTemplateView as CoreRequirementTemplateView,
  RequirementVersionView as CoreRequirementVersionView,
  RequirementsListView as CoreRequirementsListView,
} from "@catalyst-v2/core/requirements";

export type RequirementStage = CoreRequirementStage;

export type RequirementStatusKey = CoreRequirementStatusKey;

export type RequirementNextAction = CoreRequirementNextAction;

export type RequirementHoursView = Omit<
  CoreRequirementHoursView,
  "blockedReason"
> & {
  blockedReason: string | null;
};

export type RequirementFeedbackView = CoreRequirementFeedbackView;

export type RequirementVersionView = CoreRequirementVersionView;

export type RequirementTemplateView = CoreRequirementTemplateView;

export type RequirementApprovedVersionView = CoreRequirementApprovedVersionView;

export type RequirementListItemView = Omit<
  CoreRequirementListItemView,
  "lockedReason"
> & {
  lockedReason: string | null;
};

export type InitialFolderKind = CoreInitialFolderKind;

export type InitialFolderItemView = CoreInitialFolderItemView;

export type InitialFolderView = Omit<
  CoreInitialFolderView,
  "blockedReasons" | "folderSummary"
> & {
  blockedReasons: string[];
  folderSummary: string;
};

export type RequirementGroupView = Omit<CoreRequirementGroupView, "items"> & {
  items: RequirementListItemView[];
};

export type RequirementsListView = Omit<
  CoreRequirementsListView,
  "groups" | "hours" | "initialFolder"
> & {
  groups: RequirementGroupView[];
  hours: RequirementHoursView;
  initialFolder: InitialFolderView;
};

export type RequirementDetailView = Omit<
  CoreRequirementDetailView,
  "lockedReason" | "templateLockedReason"
> & {
  lockedReason: string | null;
  templateLockedReason: string | null;
};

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
