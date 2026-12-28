import {
  modeAllowsDigital,
  requirementSubmissionModeOf,
} from "@core/shared/requirement-mode";
import type { RequirementSubmissionMode } from "@core/shared/requirement-mode";

export type { RequirementSubmissionMode } from "@core/shared/requirement-mode";

export const requirementStages = [
  "pre_deployment",
  "during",
  "completion",
] as const;

export type RequirementStage = (typeof requirementStages)[number];

export const requirementStageLabels: Record<RequirementStage, string> = {
  completion: "Final requirements",
  during: "During OJT",
  pre_deployment: "Initial requirements",
};

export const requirementStatuses = [
  "missing",
  "draft",
  "submitted",
  "under_review",
  "needs_revision",
  "rejected",
  "approved",
  "superseded",
  "waived",
  "not_yet_available",
] as const;

export type RequirementStatusKey = (typeof requirementStatuses)[number];

export const requirementStatusLabels: Record<RequirementStatusKey, string> = {
  approved: "Approved",
  draft: "Draft",
  missing: "Missing",
  needs_revision: "Needs revision",
  not_yet_available: "Not yet available",
  rejected: "Rejected",
  submitted: "Submitted",
  superseded: "Superseded",
  under_review: "Under review",
  waived: "Waived",
};

export interface RequirementTemplateFacts {
  documentId: string;
  fileName: string;
  id?: string | undefined;
  publishedAt: string;
  scanStatus: string;
  sizeBytes: number;
  versionNo: number;
}

export interface RequirementVersionFacts {
  createdAt: string;
  documentId: string;
  fileName: string;
  id: string;
  isCurrent: boolean;
  notes: string | null;
  sizeBytes: number;
  versionNo: number;
}

export interface RequirementSubmissionFacts {
  approvedVersionId: string | null;
  createdAt: string;
  id: string;
  physicalReceivedAt: string | null;
  physicalReceivedNote: string | null;
  physicalReceivedByName: string | null;
  requirementTemplateId?: string | null | undefined;
  requirementTemplateVersionNo?: number | null | undefined;
  reviewFeedback: string | null;
  reviewedAt: string | null;
  reviewerName: string | null;
  slug: string;
  status: string;
  submittedAt: string | null;
  versions: RequirementVersionFacts[];
}

export interface RequirementScopeFacts {
  programAbbreviation: string | null;
  programName: string | null;
  sectionName: string | null;
  termName: string | null;
  yearLevel: number | null;
}

export interface RequirementFacts {
  allowedFileFormats: string | null;
  deadline: string | null;
  id: string;
  instructions: string | null;
  isRequired: boolean;
  name: string;
  scope: RequirementScopeFacts | null;
  slug: string;
  stage: RequirementStage;
  submissionMode: RequirementSubmissionMode;
  submissions: RequirementSubmissionFacts[];
  templates: RequirementTemplateFacts[];
}

export interface RequirementPlacementFacts {
  approvedMinutes: number;
  carryOverMinutes: number;
  companyName: string;
  id: string;
  officialMinutes?: number | undefined;
  pefThresholdHoursSnapshot?: number | null | undefined;
  requiredHoursSnapshot: number;
  slug: string;
  status: string;
}

export interface RequirementEnrollmentFacts {
  id: string;
  programId: string;
  scopeLabel: string;
  sectionId: string | null;
  termId: string;
  yearLevel: number;
}

export interface StudentRequirementsFacts {
  enrollment: RequirementEnrollmentFacts | null;
  placement: RequirementPlacementFacts | null;
  requirements: RequirementFacts[];
}

export interface RequirementUploadFileFact {
  fileName: string;
  id: string;
  mimeType: string;
  scanStatus: string;
  sizeBytes: number;
  slug: string;
  uploadedById: string;
}

export interface RequirementTemplateFileFact {
  fileName: string;
  requirementName: string;
  requirementSlug: string;
  scanStatus: string;
  storageKey: string;
  versionNo: number;
}

export interface RequirementNextAction {
  href: string;
  label: string;
}

export const requirementBlockedReasonCodes = [
  "folder_all_ready",
  "folder_placement_closed",
  "folder_placement_required",
  "folder_slot_missing",
  "folder_slot_needs_revision",
  "folder_slot_not_ready",
  "folder_slot_rejected",
  "folder_slot_superseded",
  "folder_slot_waived",
  "hours_below_target",
  "hours_gate_not_open",
  "hours_no_placement",
  "hours_no_target",
  "pef_below_target",
  "pef_no_placement",
  "pef_no_target",
  "placement_closed",
  "placement_required",
  "requirement_superseded",
  "requirement_waived",
] as const;

export type RequirementBlockedReasonCode =
  (typeof requirementBlockedReasonCodes)[number];

export interface RequirementBlockedReasonFacts {
  readonly label: string | null;
  readonly officialMinutes: number | null;
  readonly targetMinutes: number | null;
}

export interface RequirementBlockedReason {
  readonly code: RequirementBlockedReasonCode;
  readonly facts: RequirementBlockedReasonFacts;
}

const requirementReason = (
  code: RequirementBlockedReasonCode,
  facts: {
    readonly label?: string | null;
    readonly officialMinutes?: number | null;
    readonly targetMinutes?: number | null;
  } = {}
) =>
  ({
    code,
    facts: {
      label: facts.label ?? null,
      officialMinutes: facts.officialMinutes ?? null,
      targetMinutes: facts.targetMinutes ?? null,
    },
  }) satisfies RequirementBlockedReason;

export interface RequirementFolderSummary {
  readonly code: "folder_summary_ready" | "folder_summary_submit";
  readonly readyCount: number;
  readonly total: number;
}

export interface RequirementHoursView {
  approvedMinutes: number;
  blockedReason: RequirementBlockedReason | null;
  carryOverMinutes: number;
  gateOpen: boolean;
  officialMinutes: number;
  pefGateOpen: boolean;
  pefThresholdMinutes: number | null;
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
  submissionMode: RequirementSubmissionMode;
  hasTemplate: boolean;
  instructions: string | null;
  isRequired: boolean;
  late: boolean;
  locked: boolean;
  lockedReason: RequirementBlockedReason | null;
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
  blockedReasons: RequirementBlockedReason[];
  canSubmitFolder: boolean;
  folderSummary: RequirementFolderSummary;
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
  assignedTemplate: RequirementTemplateView | null;
  assignedTemplateId: string | null;
  assignedTemplateVersion: number | null;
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
  lockedReason: RequirementBlockedReason | null;
  maxSizeLabel: string;
  name: string;
  nextAction: RequirementNextAction | null;
  physicalReceivedAt: string | null;
  physicalReceivedNote: string | null;
  physicalReceivedByName: string | null;
  placement: {
    companyName: string;
    slug: string;
    status: string;
  } | null;
  replacementReady: boolean;
  scopeLabel: string;
  slug: string;
  stage: RequirementStage;
  stageLabel: string;
  status: string | null;
  submissionMode: RequirementSubmissionMode;
  statusKey: RequirementStatusKey;
  statusLabel: string;
  submittedAt: string | null;
  template: RequirementTemplateView | null;
  templateLocked: boolean;
  templateLockedReason: RequirementBlockedReason | null;
  templateVersions: RequirementTemplateView[];
  versions: RequirementVersionView[];
}

const formatMimes = {
  jpg: "image/jpeg",
  pdf: "application/pdf",
  png: "image/png",
} as const;

type FormatKey = keyof typeof formatMimes;

const formatKeys: readonly FormatKey[] = ["pdf", "jpg", "png"];

const formatLabels: Record<FormatKey, string> = {
  jpg: "JPG",
  pdf: "PDF",
  png: "PNG",
};

const normalizeStage = (value: string) =>
  value === "during" || value === "completion" ? value : "pre_deployment";

export const requirementStageOf = normalizeStage;

const formatsLabelOf = (labels: readonly string[]) => {
  if (labels.length === 0) {
    return "PDF";
  }

  if (labels.length === 1) {
    return labels.at(0) ?? "PDF";
  }

  if (labels.length === 2) {
    return labels.join(" or ");
  }

  const leading = labels.slice(0, -1).join(", ");
  const last = labels.at(-1) ?? "";

  return `${leading}, or ${last}`;
};

export const requirementFormatProfile = (allowedFileFormats: string | null) => {
  const tokens = new Set(
    (allowedFileFormats ?? "")
      .toLowerCase()
      .split(/[^a-z0-9]+/u)
      .filter((token) => token.length > 0)
  );

  const wantsJpg = tokens.has("jpg") || tokens.has("jpeg");
  const wantsPng = tokens.has("png");
  const wantsPdf = tokens.has("pdf") || (!wantsJpg && !wantsPng);

  const wantedFormats: Record<FormatKey, boolean> = {
    jpg: wantsJpg,
    pdf: wantsPdf,
    png: wantsPng,
  };

  const keys = formatKeys.filter((key) => wantedFormats[key]);

  const labels = keys.map((key) => formatLabels[key]);

  const label = formatsLabelOf(labels);

  return {
    acceptedMimeTypes: keys.map((key) => formatMimes[key]),
    allowedFormats: labels,
    allowedFormatsLabel: label,
  };
};

export type RequirementFileProblemKind =
  | "file_empty"
  | "file_failed_safety_check"
  | "file_infected_scan"
  | "file_too_large"
  | "file_type_invalid";

export interface RequirementFileProblemFacts {
  readonly allowedFormatsLabel: string;
  readonly kind: RequirementFileProblemKind;
}

export const requirementFileProblemFacts = (input: {
  acceptedMimeTypes: readonly string[];
  allowedFormatsLabel: string;
  maxBytes: number;
  mimeType: string;
  mode: "draft" | "submit";
  scanStatus: string;
  sizeBytes: number;
}) => {
  if (input.scanStatus === "infected") {
    return {
      allowedFormatsLabel: input.allowedFormatsLabel,
      kind:
        input.mode === "submit"
          ? "file_failed_safety_check"
          : "file_infected_scan",
    } satisfies RequirementFileProblemFacts;
  }

  if (!Number.isFinite(input.sizeBytes) || input.sizeBytes <= 0) {
    return {
      allowedFormatsLabel: input.allowedFormatsLabel,
      kind: "file_empty",
    } satisfies RequirementFileProblemFacts;
  }

  if (input.sizeBytes > input.maxBytes) {
    return {
      allowedFormatsLabel: input.allowedFormatsLabel,
      kind: "file_too_large",
    } satisfies RequirementFileProblemFacts;
  }

  if (!input.acceptedMimeTypes.includes(input.mimeType.toLowerCase())) {
    return {
      allowedFormatsLabel: input.allowedFormatsLabel,
      kind: "file_type_invalid",
    } satisfies RequirementFileProblemFacts;
  }

  return null;
};

const requirementScopeLabel = (scope: RequirementScopeFacts | null) => {
  if (scope === null) {
    return "School-wide";
  }

  const program = scope.programAbbreviation ?? scope.programName;

  const parts = [
    scope.sectionName,
    program,
    scope.yearLevel === null ? null : `Year ${scope.yearLevel}`,
    scope.termName,
  ].filter((part): part is string => part !== null && part.trim().length > 0);

  return parts.length > 0 ? parts.join(" · ") : "School-wide";
};

const manilaDayFormat = new Intl.DateTimeFormat("en-CA", {
  day: "2-digit",
  month: "2-digit",
  timeZone: "Asia/Manila",
  year: "numeric",
});

export const requirementDateKey = (date: Date) => {
  const parts = manilaDayFormat.formatToParts(date);
  const values = new Map(parts.map((part) => [part.type, part.value]));

  return `${values.get("year") ?? "1970"}-${values.get("month") ?? "01"}-${values.get("day") ?? "01"}`;
};

const closedPlacementStatuses = [
  "cancelled",
  "completed",
  "terminated",
] as const;

const isClosedPlacement = (status: string) =>
  closedPlacementStatuses.some((value) => value === status);

const positiveHoursMinutes = (hours: number | null | undefined) =>
  hours !== null && hours !== undefined && hours > 0 ? hours * 60 : null;

const hoursBlockedReasonOf = (input: {
  gateOpen: boolean;
  officialMinutes: number;
  placement: RequirementPlacementFacts | null;
  targetMinutes: number | null;
}) => {
  if (input.placement === null) {
    return requirementReason("hours_no_placement");
  }

  if (input.targetMinutes === null) {
    return requirementReason("hours_no_target");
  }

  if (!input.gateOpen) {
    return requirementReason("hours_below_target", {
      officialMinutes: input.officialMinutes,
      targetMinutes: input.targetMinutes,
    });
  }

  return null;
};

export const deriveRequirementHours = (
  placement: RequirementPlacementFacts | null
) => {
  const rawApprovedMinutes = placement?.approvedMinutes ?? 0;
  const carryOverMinutes = placement?.carryOverMinutes ?? 0;

  const officialMinutes =
    placement?.officialMinutes ?? rawApprovedMinutes + carryOverMinutes;

  const approvedMinutes = placement?.officialMinutes ?? rawApprovedMinutes;

  const targetMinutes =
    placement === null
      ? null
      : positiveHoursMinutes(placement.requiredHoursSnapshot);

  const pefThresholdMinutes =
    placement === null
      ? null
      : positiveHoursMinutes(placement.pefThresholdHoursSnapshot);

  const gateOpen = targetMinutes !== null && officialMinutes >= targetMinutes;

  const pefGateOpen =
    pefThresholdMinutes !== null && officialMinutes >= pefThresholdMinutes;

  const blockedReason = hoursBlockedReasonOf({
    gateOpen,
    officialMinutes,
    placement,
    targetMinutes,
  });

  return {
    approvedMinutes,
    blockedReason,
    carryOverMinutes,
    gateOpen,
    officialMinutes,
    pefGateOpen,
    pefThresholdMinutes,
    targetMinutes,
  };
};

export const isPefRequirement = (
  requirement: Pick<RequirementFacts, "name" | "slug">
) =>
  requirement.slug.startsWith("performance-evaluation-form") ||
  requirement.name.toLowerCase().includes("performance evaluation");

const pefLockedReason = (
  placement: RequirementPlacementFacts | null,
  hours: RequirementHoursView
) => {
  if (placement === null) {
    return requirementReason("pef_no_placement");
  }

  if (hours.pefThresholdMinutes === null) {
    return requirementReason("pef_no_target", {
      officialMinutes: hours.officialMinutes,
    });
  }

  return requirementReason("pef_below_target", {
    officialMinutes: hours.officialMinutes,
    targetMinutes: hours.pefThresholdMinutes,
  });
};

const requirementGateOpen = (
  requirement: RequirementFacts,
  hours: RequirementHoursView
) => (isPefRequirement(requirement) ? hours.pefGateOpen : hours.gateOpen);

interface DerivedRequirementCore {
  approvedVersion: RequirementVersionFacts | null;
  canRemove: boolean;
  canReplace: boolean;
  canSubmit: boolean;
  canUpload: boolean;
  currentVersion: RequirementVersionFacts | null;
  feedback: RequirementFeedbackView | null;
  late: boolean;
  latestSubmission: RequirementSubmissionFacts | null;
  locked: boolean;
  lockedReason: RequirementBlockedReason | null;
  nextAction: RequirementNextAction | null;
  rawStatus: string | null;
  replacementReady: boolean;
  statusKey: RequirementStatusKey;
  statusLabel: string;
  template: RequirementTemplateView | null;
  templateLocked: boolean;
  templateLockedReason: RequirementBlockedReason | null;
  templateVersions: RequirementTemplateView[];
  versions: RequirementVersionView[];
}

const submissionStatusKeys: readonly RequirementStatusKey[] = [
  "submitted",
  "under_review",
  "needs_revision",
  "rejected",
  "approved",
  "superseded",
  "waived",
];

const isKnownSubmissionStatus = (
  value: string
): value is (typeof submissionStatusKeys)[number] =>
  submissionStatusKeys.some((status) => status === value);

const nextActionFor = (input: {
  locked: boolean;
  placement: RequirementPlacementFacts | null;
  replacementReady: boolean;
  slug: string;
  statusKey: RequirementStatusKey;
}) => {
  if (input.locked) {
    if (input.placement !== null && input.statusKey === "not_yet_available") {
      return { href: "/student/records", label: "Wait for approved hours" };
    }

    return null;
  }

  if (input.statusKey === "missing") {
    return {
      href: `/student/requirements/${input.slug}#upload`,
      label: "Upload draft",
    };
  }

  if (input.statusKey === "draft") {
    return {
      href: `/student/requirements/${input.slug}#submit`,
      label: "Submit requirement",
    };
  }

  if (input.statusKey === "needs_revision") {
    return input.replacementReady
      ? {
          href: `/student/requirements/${input.slug}#submit`,
          label: "Submit revision",
        }
      : {
          href: `/student/requirements/${input.slug}#upload`,
          label: "Upload corrected file",
        };
  }

  if (input.statusKey === "rejected") {
    return {
      href: `/student/requirements/${input.slug}#feedback`,
      label: "View feedback",
    };
  }

  return null;
};

const lateExemptStatuses: readonly RequirementStatusKey[] = [
  "approved",
  "submitted",
  "superseded",
  "under_review",
  "waived",
];

const submissionVersionsOf = (submission: RequirementSubmissionFacts | null) =>
  [...(submission?.versions ?? [])].toSorted(
    (left, right) => left.versionNo - right.versionNo
  );

const currentVersionOf = (
  versions: readonly RequirementVersionFacts[],
  latestVersion: RequirementVersionFacts | null
) => versions.find((version) => version.isCurrent) ?? latestVersion;

const requirementStatusKeyOf = (input: {
  currentVersion: RequirementVersionFacts | null;
  hours: RequirementHoursView;
  latestSubmission: RequirementSubmissionFacts | null;
  placement: RequirementPlacementFacts | null;
  requirement: RequirementFacts;
}) => {
  const { currentVersion, hours, latestSubmission, placement, requirement } =
    input;

  let statusKey: RequirementStatusKey;

  if (latestSubmission === null) {
    statusKey =
      placement === null ||
      (requirement.stage === "completion" &&
        !requirementGateOpen(requirement, hours))
        ? "not_yet_available"
        : "missing";
  } else if (latestSubmission.status === "pending_submission") {
    statusKey = currentVersion === null ? "missing" : "draft";
  } else if (isKnownSubmissionStatus(latestSubmission.status)) {
    statusKey = latestSubmission.status;
  } else {
    statusKey = "missing";
  }

  return statusKey;
};

const replacementReadyOf = (input: {
  latestSubmission: RequirementSubmissionFacts | null;
  latestVersion: RequirementVersionFacts | null;
  statusKey: RequirementStatusKey;
}) => {
  if (
    input.statusKey !== "needs_revision" ||
    input.latestSubmission === null ||
    input.latestVersion === null
  ) {
    return false;
  }

  return (
    input.latestSubmission.reviewedAt === null ||
    Date.parse(input.latestVersion.createdAt) >
      Date.parse(input.latestSubmission.reviewedAt)
  );
};

const lockedStateOf = (input: {
  hours: RequirementHoursView;
  placement: RequirementPlacementFacts | null;
  placementClosed: boolean;
  requirement: RequirementFacts;
  statusKey: RequirementStatusKey;
}) => {
  if (input.statusKey === "superseded") {
    return {
      locked: true,
      lockedReason: requirementReason("requirement_superseded"),
    };
  }

  if (input.statusKey === "waived") {
    return {
      locked: true,
      lockedReason: requirementReason("requirement_waived"),
    };
  }

  if (input.placement === null) {
    return {
      locked: true,
      lockedReason: requirementReason("placement_required"),
    };
  }

  if (input.placementClosed) {
    return {
      locked: true,
      lockedReason: requirementReason("placement_closed"),
    };
  }

  if (
    input.requirement.stage === "completion" &&
    !requirementGateOpen(input.requirement, input.hours)
  ) {
    return {
      locked: true,
      lockedReason: isPefRequirement(input.requirement)
        ? pefLockedReason(input.placement, input.hours)
        : (input.hours.blockedReason ??
          requirementReason("hours_gate_not_open")),
    };
  }

  return { locked: false, lockedReason: null };
};

const isRequirementLate = (input: {
  deadline: string | null;
  statusKey: RequirementStatusKey;
  today: string;
}) =>
  input.deadline !== null &&
  input.today > input.deadline &&
  !lateExemptStatuses.some((status) => status === input.statusKey);

const isPendingSubmission = (submission: RequirementSubmissionFacts | null) =>
  submission !== null &&
  submission.status === "pending_submission" &&
  submission.submittedAt === null;

const requirementPermissionsOf = (input: {
  actionable: boolean;
  currentVersion: RequirementVersionFacts | null;
  latestSubmission: RequirementSubmissionFacts | null;
  modeAllowsDigital: boolean;
  replacementReady: boolean;
  statusKey: RequirementStatusKey;
  versionCount: number;
}) => {
  const canUpload =
    input.actionable &&
    input.modeAllowsDigital &&
    (input.statusKey === "missing" ||
      input.statusKey === "draft" ||
      input.statusKey === "needs_revision");

  const canReplace = canUpload && input.versionCount > 0;

  const canRemove =
    input.actionable &&
    input.modeAllowsDigital &&
    ((input.statusKey === "draft" &&
      isPendingSubmission(input.latestSubmission)) ||
      (input.statusKey === "needs_revision" && input.replacementReady));

  const canSubmit =
    input.actionable &&
    input.modeAllowsDigital &&
    ((input.statusKey === "draft" && input.currentVersion !== null) ||
      (input.statusKey === "needs_revision" && input.replacementReady));

  return { canRemove, canReplace, canSubmit, canUpload };
};

const requirementFeedbackOf = (
  submission: RequirementSubmissionFacts | null
) => {
  if (submission === null) {
    return null;
  }

  const feedbackText = submission.reviewFeedback?.trim() ?? "";
  const reviewerName = submission.reviewerName?.trim() ?? "";

  if (
    feedbackText.length === 0 &&
    submission.reviewedAt === null &&
    reviewerName.length === 0
  ) {
    return null;
  }

  return {
    reviewedAt: submission.reviewedAt,
    reviewerName: reviewerName.length > 0 ? reviewerName : null,
    text: feedbackText,
  };
};

const templateStateOf = (input: {
  hours: RequirementHoursView;
  placement: RequirementPlacementFacts | null;
  requirement: RequirementFacts;
}) => {
  const templates = [...input.requirement.templates].toSorted(
    (left, right) => right.versionNo - left.versionNo
  );

  const templateVersions: RequirementTemplateView[] = templates.map(
    (template) => ({
      fileName: template.fileName,
      href: `/student/requirements/${input.requirement.slug}/template/${template.versionNo}`,
      publishedAt: template.publishedAt,
      ready: template.scanStatus === "clean",
      sizeBytes: template.sizeBytes,
      version: template.versionNo,
    })
  );

  const template = templateVersions.find((version) => version.ready) ?? null;

  const templateLocked =
    isPefRequirement(input.requirement) && !input.hours.pefGateOpen;

  const templateLockedReason = templateLocked
    ? pefLockedReason(input.placement, input.hours)
    : null;

  return { template, templateLocked, templateLockedReason, templateVersions };
};

const approvedVersionOf = (input: {
  latestSubmission: RequirementSubmissionFacts | null;
  versions: readonly RequirementVersionFacts[];
}) => {
  const approvedVersionId = input.latestSubmission?.approvedVersionId ?? null;

  if (approvedVersionId === null) {
    return null;
  }

  return (
    input.versions.find((version) => version.id === approvedVersionId) ?? null
  );
};

const deriveRequirementCore = (
  requirement: RequirementFacts,
  placement: RequirementPlacementFacts | null,
  hours: RequirementHoursView,
  today: string
) => {
  const latestSubmission = requirement.submissions[0] ?? null;
  const versions = submissionVersionsOf(latestSubmission);
  const latestVersion = versions.at(-1) ?? null;
  const currentVersion = currentVersionOf(versions, latestVersion);
  const rawStatus = latestSubmission?.status ?? null;

  const placementClosed =
    placement !== null && isClosedPlacement(placement.status);

  const statusKey = requirementStatusKeyOf({
    currentVersion,
    hours,
    latestSubmission,
    placement,
    requirement,
  });

  const replacementReady = replacementReadyOf({
    latestSubmission,
    latestVersion,
    statusKey,
  });

  const { locked, lockedReason } = lockedStateOf({
    hours,
    placement,
    placementClosed,
    requirement,
    statusKey,
  });

  const late = isRequirementLate({
    deadline: requirement.deadline,
    statusKey,
    today,
  });

  const actionable = placement !== null && !placementClosed && !locked;

  const allowsDigital = modeAllowsDigital(
    requirementSubmissionModeOf(requirement.submissionMode)
  );

  const permissions = requirementPermissionsOf({
    actionable,
    currentVersion,
    latestSubmission,
    modeAllowsDigital: allowsDigital,
    replacementReady,
    statusKey,
    versionCount: versions.length,
  });

  const feedback = requirementFeedbackOf(latestSubmission);

  const templateState = templateStateOf({ hours, placement, requirement });

  const approvedVersion = approvedVersionOf({ latestSubmission, versions });

  return {
    ...permissions,
    ...templateState,
    approvedVersion,
    currentVersion,
    feedback,
    late,
    latestSubmission,
    locked,
    lockedReason,
    nextAction: nextActionFor({
      locked,
      placement,
      replacementReady,
      slug: requirement.slug,
      statusKey,
    }),
    rawStatus,
    replacementReady,
    statusKey,
    statusLabel: requirementStatusLabels[statusKey],
    versions: versions.map((version) => ({
      createdAt: version.createdAt,
      documentId: version.documentId,
      fileName: version.fileName,
      href: `/student/files/${version.documentId}`,
      isCurrent: version.isCurrent,
      notes: version.notes,
      sizeBytes: version.sizeBytes,
      versionNo: version.versionNo,
    })),
  };
};

const folderSlots = [
  {
    kind: "company_acceptance",
    label: "Company Acceptance Form",
    pattern: /acceptance/iu,
    slug: "company-acceptance-form",
  },
  {
    kind: "memorandum_of_agreement",
    label: "Memorandum of Agreement (MOA)",
    pattern: /(?:memorandum of agreement|\bmoa\b)/iu,
    slug: "moa",
  },
  {
    kind: "statement_of_co_responsibility",
    label: "Statement of Co-Responsibility (SCR)",
    pattern: /(?:co[- ]responsibility|\bscr\b)/iu,
    slug: "scr",
  },
  {
    kind: "valid_ids",
    label: "Valid IDs (student and parent or guardian)",
    pattern: /(?:valid ids?|\bids?\b)/iu,
    slug: "valid-ids",
  },
  {
    kind: "certificate_of_matriculation",
    label: "Certificate of Matriculation (COM)",
    pattern: /(?:certificate of matriculation|\bcom\b)/iu,
    slug: "com",
  },
] as const satisfies readonly {
  kind: InitialFolderKind;
  label: string;
  pattern: RegExp;
  slug: string;
}[];

interface FolderSlotState extends InitialFolderItemView {
  needsSubmit: boolean;
  ready: boolean;
}

const toFolderItemView = (slot: FolderSlotState) => ({
  feedback: slot.feedback,
  kind: slot.kind,
  label: slot.label,
  replacementReady: slot.replacementReady,
  requirementSlug: slot.requirementSlug,
  statusKey: slot.statusKey,
  statusLabel: slot.statusLabel,
});

const folderSlotReady = (
  core: DerivedRequirementCore,
  mode: RequirementSubmissionMode
) => {
  const submission = core.latestSubmission;

  if (submission === null) {
    return false;
  }

  const waived = submission.status === "waived";

  const digitalReady =
    waived ||
    core.statusKey === "approved" ||
    core.statusKey === "submitted" ||
    core.statusKey === "under_review" ||
    core.statusKey === "draft" ||
    (core.statusKey === "needs_revision" && core.replacementReady);

  const physicalReady = waived || submission.physicalReceivedAt !== null;

  if (mode === "physical") {
    return physicalReady;
  }

  if (mode === "digital") {
    return digitalReady;
  }

  if (mode === "both") {
    return digitalReady && physicalReady;
  }

  return digitalReady || physicalReady;
};

const folderSlotNeedsSubmit = (
  core: DerivedRequirementCore,
  mode: RequirementSubmissionMode
) =>
  modeAllowsDigital(mode) &&
  (core.statusKey === "draft" ||
    (core.statusKey === "needs_revision" && core.replacementReady));

const folderSlotStateOf = (
  slot: (typeof folderSlots)[number],
  preDeployment: readonly {
    requirement: RequirementFacts;
    core: DerivedRequirementCore;
  }[],
  used: Set<string>
) => {
  const bySlug = preDeployment.find(
    (entry) => entry.requirement.slug === slot.slug
  );

  const match =
    bySlug ??
    preDeployment.find(
      (entry) =>
        !used.has(entry.requirement.slug) &&
        slot.pattern.test(entry.requirement.name)
    );

  if (match === undefined) {
    const missing: FolderSlotState = {
      feedback: null,
      kind: slot.kind,
      label: slot.label,
      needsSubmit: false,
      ready: false,
      replacementReady: false,
      requirementSlug: null,
      statusKey: "missing",
      statusLabel: requirementStatusLabels.missing,
    };

    return missing;
  }

  used.add(match.requirement.slug);

  const { core, requirement } = match;

  const requirementMode = requirementSubmissionModeOf(
    requirement.submissionMode
  );

  const state: FolderSlotState = {
    feedback: core.feedback?.text ?? null,
    kind: slot.kind,
    label: slot.label,
    needsSubmit: folderSlotNeedsSubmit(core, requirementMode),
    ready: folderSlotReady(core, requirementMode),
    replacementReady: core.replacementReady,
    requirementSlug: match.requirement.slug,
    statusKey: core.statusKey,
    statusLabel: core.statusLabel,
  };

  return state;
};

const folderSlotReasonByStatus: Record<
  RequirementStatusKey,
  RequirementBlockedReasonCode
> = {
  approved: "folder_slot_not_ready",
  draft: "folder_slot_not_ready",
  missing: "folder_slot_missing",
  needs_revision: "folder_slot_needs_revision",
  not_yet_available: "folder_slot_not_ready",
  rejected: "folder_slot_rejected",
  submitted: "folder_slot_not_ready",
  superseded: "folder_slot_superseded",
  under_review: "folder_slot_not_ready",
  waived: "folder_slot_waived",
};

const folderSlotBlockedReason = (slot: FolderSlotState) => {
  const code =
    slot.requirementSlug === null
      ? "folder_slot_missing"
      : folderSlotReasonByStatus[slot.statusKey];

  return requirementReason(code, { label: slot.label });
};

const folderBlockedReasonsOf = (input: {
  allReady: boolean;
  anyNeedsSubmit: boolean;
  closed: boolean;
  placement: RequirementPlacementFacts | null;
  slots: readonly FolderSlotState[];
}) => {
  if (input.placement === null) {
    return [requirementReason("folder_placement_required")];
  }

  if (input.closed) {
    return [requirementReason("folder_placement_closed")];
  }

  const reasons = input.slots.flatMap((slot) =>
    slot.ready ? [] : [folderSlotBlockedReason(slot)]
  );

  if (input.allReady && !input.anyNeedsSubmit) {
    reasons.push(requirementReason("folder_all_ready"));
  }

  return reasons;
};

const buildInitialFolder = (
  placement: RequirementPlacementFacts | null,
  derived: readonly {
    requirement: RequirementFacts;
    core: DerivedRequirementCore;
  }[]
) => {
  const preDeployment = derived.filter(
    (entry) => entry.requirement.stage === "pre_deployment"
  );

  const used = new Set<string>();

  const slots: FolderSlotState[] = folderSlots.map((slot) =>
    folderSlotStateOf(slot, preDeployment, used)
  );

  const closed = placement !== null && isClosedPlacement(placement.status);
  const readyCount = slots.filter((slot) => slot.ready).length;
  const allReady = slots.every((slot) => slot.ready);
  const anyNeedsSubmit = slots.some((slot) => slot.needsSubmit);

  const canSubmitFolder =
    placement !== null && !closed && allReady && anyNeedsSubmit;

  const blockedReasons = folderBlockedReasonsOf({
    allReady,
    anyNeedsSubmit,
    closed,
    placement,
    slots,
  });

  const folderSummary: RequirementFolderSummary = {
    code: canSubmitFolder ? "folder_summary_submit" : "folder_summary_ready",
    readyCount,
    total: slots.length,
  };

  return {
    blockedReasons,
    canSubmitFolder,
    folderSummary,
    items: slots.map(toFolderItemView),
    missingLabels: slots.flatMap((slot) => (slot.ready ? [] : [slot.label])),
    readyCount,
    total: slots.length,
  };
};

export const buildRequirementsList = (input: {
  facts: StudentRequirementsFacts;
  today: string;
}) => {
  const { facts, today } = input;
  const hours = deriveRequirementHours(facts.placement);

  const derived = facts.requirements.map((requirement) => ({
    core: deriveRequirementCore(requirement, facts.placement, hours, today),
    requirement,
  }));

  const groupItems = new Map<RequirementStage, RequirementListItemView[]>();

  for (const stage of requirementStages) {
    groupItems.set(stage, []);
  }

  for (const { core, requirement } of derived) {
    const item: RequirementListItemView = {
      deadline: requirement.deadline,
      submissionMode: requirement.submissionMode,
      hasTemplate: core.template !== null,
      instructions: requirement.instructions,
      isRequired: requirement.isRequired,
      late: core.late,
      locked: core.locked,
      lockedReason: core.lockedReason,
      name: requirement.name,
      nextAction: core.nextAction,
      slug: requirement.slug,
      statusKey: core.statusKey,
      statusLabel: core.statusLabel,
      templateVersion: core.template?.version ?? null,
    };

    groupItems.get(requirement.stage)?.push(item);
  }

  return {
    groups: requirementStages.map((stage) => ({
      items: groupItems.get(stage) ?? [],
      label: requirementStageLabels[stage],
      stage,
    })),
    hours,
    initialFolder: buildInitialFolder(facts.placement, derived),
    placement:
      facts.placement === null
        ? null
        : {
            companyName: facts.placement.companyName,
            slug: facts.placement.slug,
            status: facts.placement.status,
          },
  };
};

export const buildRequirementDetail = (input: {
  facts: StudentRequirementsFacts;
  requirementSlug: string;
  today: string;
}) => {
  const { facts, requirementSlug, today } = input;

  const requirement = facts.requirements.find(
    (entry) => entry.slug === requirementSlug
  );

  if (requirement === undefined) {
    return null;
  }

  const hours = deriveRequirementHours(facts.placement);

  const core = deriveRequirementCore(
    requirement,
    facts.placement,
    hours,
    today
  );

  const profile = requirementFormatProfile(requirement.allowedFileFormats);

  const currentVersionView =
    core.currentVersion === null
      ? null
      : (core.versions.find(
          (version) => version.versionNo === core.currentVersion?.versionNo
        ) ?? null);

  const assignedTemplateVersion =
    core.latestSubmission?.requirementTemplateVersionNo ?? null;

  const assignedTemplateId =
    core.latestSubmission?.requirementTemplateId ?? null;

  const assignedTemplate =
    assignedTemplateVersion === null
      ? null
      : (core.templateVersions.find(
          (template) => template.version === assignedTemplateVersion
        ) ?? null);

  return {
    acceptedMimeTypes: profile.acceptedMimeTypes,
    allowedFormats: profile.allowedFormats,
    allowedFormatsLabel: profile.allowedFormatsLabel,
    assignedTemplate,
    assignedTemplateId,
    assignedTemplateVersion,
    approvedVersion:
      core.approvedVersion === null
        ? null
        : {
            documentId: core.approvedVersion.documentId,
            fileName: core.approvedVersion.fileName,
            sizeBytes: core.approvedVersion.sizeBytes,
            versionNo: core.approvedVersion.versionNo,
          },
    canRemove: core.canRemove,
    canReplace: core.canReplace,
    canSubmit: core.canSubmit,
    canUpload: core.canUpload,
    currentVersion: currentVersionView,
    deadline: requirement.deadline,
    feedback: core.feedback,
    instructions: requirement.instructions,
    isRequired: requirement.isRequired,
    late: core.late,
    locked: core.locked,
    lockedReason: core.lockedReason,
    maxSizeLabel: "10 MB",
    name: requirement.name,
    nextAction: core.nextAction,
    physicalReceivedAt: core.latestSubmission?.physicalReceivedAt ?? null,
    physicalReceivedByName:
      core.latestSubmission?.physicalReceivedByName ?? null,
    physicalReceivedNote: core.latestSubmission?.physicalReceivedNote ?? null,
    placement:
      facts.placement === null
        ? null
        : {
            companyName: facts.placement.companyName,
            slug: facts.placement.slug,
            status: facts.placement.status,
          },
    replacementReady: core.replacementReady,
    scopeLabel: requirementScopeLabel(requirement.scope),
    slug: requirement.slug,
    stage: requirement.stage,
    stageLabel: requirementStageLabels[requirement.stage],
    status: core.rawStatus,
    statusKey: core.statusKey,
    statusLabel: core.statusLabel,
    submissionMode: requirement.submissionMode,
    submittedAt: core.latestSubmission?.submittedAt ?? null,
    template: core.template,
    templateLocked: core.templateLocked,
    templateLockedReason: core.templateLockedReason,
    templateVersions: core.templateVersions,
    versions: core.versions,
  };
};
