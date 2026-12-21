import type { RequirementStage, RequirementStatusKey } from "./types.ts";

export const requirementStatusTone = (statusKey: RequirementStatusKey) => {
  if (statusKey === "approved") {
    return "success";
  }

  if (statusKey === "rejected") {
    return "danger";
  }

  if (statusKey === "missing" || statusKey === "needs_revision") {
    return "warning";
  }

  if (statusKey === "draft" || statusKey === "under_review") {
    return "attention";
  }

  if (statusKey === "submitted") {
    return "active";
  }

  if (statusKey === "superseded" || statusKey === "waived") {
    return "neutral";
  }

  return "neutral";
};

export const isTerminalRequirementStatus = (statusKey: RequirementStatusKey) =>
  statusKey === "superseded" || statusKey === "waived";

export const terminalRequirementTitle = (statusKey: RequirementStatusKey) => {
  if (statusKey === "superseded") {
    return "Requirement superseded";
  }

  if (statusKey === "waived") {
    return "Requirement waived";
  }

  return "";
};

export const terminalRequirementNotice = (statusKey: RequirementStatusKey) => {
  if (statusKey === "superseded") {
    return "This requirement was superseded. No further action is needed.";
  }

  if (statusKey === "waived") {
    return "This requirement was waived. No further action is needed.";
  }

  return "";
};

export const priorFeedbackLabel = (statusKey: RequirementStatusKey) => {
  if (statusKey === "superseded") {
    return "Earlier feedback before this requirement was superseded";
  }

  if (statusKey === "waived") {
    return "Earlier feedback before this requirement was waived";
  }

  return "Earlier feedback";
};

export const requirementStageHelp: Record<RequirementStage, string> = {
  completion:
    "Final requirements open when official approved hours reach the hours target.",
  during: "Required while OJT is ongoing. Deadlines use Philippine time.",
  pre_deployment:
    "Required before deployment clearance. Submit the initial folder together when ready.",
};

export const requirementStageTitle = (stage: RequirementStage, label: string) =>
  stage === "pre_deployment" ? "Initial requirements" : label;

export const uploadButtonLabel = (input: {
  canReplace: boolean;
  replacementReady: boolean;
  statusKey: RequirementStatusKey;
}) => {
  if (input.statusKey === "needs_revision") {
    return "Upload corrected file";
  }

  if (input.canReplace) {
    return "Replace file";
  }

  return "Save draft";
};

export const uploadPendingLabel = (input: {
  canReplace: boolean;
  statusKey: RequirementStatusKey;
}) => {
  if (input.statusKey === "needs_revision") {
    return "Uploading corrected file…";
  }

  if (input.canReplace) {
    return "Replacing file…";
  }

  return "Saving draft…";
};

export const uploadSuccessMessage = (
  input: {
    fileName: string;
    statusKey: RequirementStatusKey;
  },
  requirementName: string
) =>
  input.statusKey === "needs_revision"
    ? `Corrected file ${input.fileName} saved to ${requirementName}. Submit the revision when ready for adviser review.`
    : `Draft ${input.fileName} saved to ${requirementName}. Submit it when ready for adviser review.`;

export const submitSuccessMessage = (
  input: {
    fileName: string;
    isRevision: boolean;
    versionNo: number;
  },
  requirementName: string
) =>
  input.isRevision
    ? `Revision ${input.fileName} (version ${input.versionNo}) submitted for ${requirementName}. It is now with your adviser for review.`
    : `Submitted ${input.fileName} (version ${input.versionNo}) for ${requirementName}. It is now with your adviser for review.`;

export const folderSuccessMessage = (input: {
  retainedApproved: string[];
  submitted: { label: string; slug: string }[];
}) => {
  const submitted = input.submitted.map((item) => item.label);

  let submittedText = submitted[0] ?? "";

  if (submitted.length === 2) {
    submittedText = `${submitted[0]} and ${submitted[1]}`;
  } else if (submitted.length > 2) {
    submittedText = `${submitted.slice(0, -1).join(", ")}, and ${submitted.at(-1)}`;
  }

  const retainedText =
    input.retainedApproved.length === 0
      ? ""
      : ` Unchanged: ${input.retainedApproved.join(", ")}.`;

  return `Submitted ${submittedText} for adviser review.${retainedText}`;
};

export const formatBytes = (bytes: number) => {
  if (!Number.isFinite(bytes) || bytes <= 0) {
    return "0 KB";
  }

  if (bytes < 1024 * 1024) {
    return `${Math.max(1, Math.round(bytes / 1024))} KB`;
  }

  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
};
