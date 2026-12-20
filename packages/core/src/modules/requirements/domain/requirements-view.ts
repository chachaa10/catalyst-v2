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
  submissions: RequirementSubmissionFacts[];
  templates: RequirementTemplateFacts[];
}

export interface RequirementPlacementFacts {
  approvedMinutes: number;
  carryOverMinutes: number;
  companyName: string;
  id: string;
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
  | "statement_of_co_responsibility";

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
  statusKey: RequirementStatusKey;
  statusLabel: string;
  submittedAt: string | null;
  template: RequirementTemplateView | null;
  templateLocked: boolean;
  templateLockedReason: string | null;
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

const normalizeStage = (value: string): RequirementStage =>
  value === "during" || value === "completion" ? value : "pre_deployment";

export const requirementStageOf = normalizeStage;

export const requirementFormatProfile = (allowedFileFormats: string | null) => {
  const tokens = new Set((allowedFileFormats ?? "")
    .toLowerCase()
    .split(/[^a-z0-9]+/u)
    .filter((token) => token.length > 0));
  const wantsJpg = tokens.has("jpg") || tokens.has("jpeg");
  const wantsPng = tokens.has("png");
  const wantsPdf = tokens.has("pdf") || (!wantsJpg && !wantsPng);

  const keys = formatKeys.filter((key) =>
    key === "pdf" ? wantsPdf : key === "jpg" ? wantsJpg : wantsPng
  );

  const labels = keys.map((key) => formatLabels[key]);

  const label =
    labels.length === 0
      ? "PDF"
      : labels.length === 1
        ? labels[0]!
        : labels.length === 2
          ? `${labels[0]} or ${labels[1]}`
          : `${labels.slice(0, -1).join(", ")}, or ${labels.at(-1)}`;

  return {
    acceptedMimeTypes: keys.map((key) => formatMimes[key]),
    allowedFormats: labels,
    allowedFormatsLabel: label,
    uploadError: uploadErrorForAllowedFormats(label),
  };
};

export function uploadErrorForAllowedFormats(label: string) {
  return label === "PDF" ? "Upload a PDF file." : `Upload a ${label} file.`;
}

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

export const requirementFileProblem = (input: {
  acceptedMimeTypes: readonly string[];
  allowedFormatsLabel: string;
  maxBytes: number;
  mimeType: string;
  mode: "draft" | "submit";
  scanStatus: string;
  sizeBytes: number;
}): string | null => {
  const problem = requirementFileProblemFacts(input);

  if (problem === null) {
    return null;
  }

  if (problem.kind === "file_failed_safety_check") {
    return "This file failed the safety check. Upload a clean PDF before submitting.";
  }

  if (problem.kind === "file_infected_scan") {
    return "The file failed the safety scan. Upload another file.";
  }

  if (problem.kind === "file_empty") {
    return "The file is empty.";
  }

  if (problem.kind === "file_too_large") {
    return "The file is larger than 10 MB.";
  }

  return uploadErrorForAllowedFormats(problem.allowedFormatsLabel);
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

export const requirementMinutesLabel = (minutes: number) => {
  const whole = Math.max(0, Math.round(minutes));
  const hours = Math.floor(whole / 60);
  const rest = whole % 60;

  if (hours === 0) {
    return `${rest} min`;
  }

  return rest === 0 ? `${hours} h` : `${hours} h ${rest} min`;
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

export const deriveRequirementHours = (
  placement: RequirementPlacementFacts | null
): RequirementHoursView => {
  const approvedMinutes = placement?.approvedMinutes ?? 0;
  const carryOverMinutes = placement?.carryOverMinutes ?? 0;
  const officialMinutes = approvedMinutes + carryOverMinutes;

  const targetMinutes =
    placement !== null && placement.requiredHoursSnapshot > 0
      ? placement.requiredHoursSnapshot * 60
      : null;

  const gateOpen =
    placement !== null &&
    targetMinutes !== null &&
    officialMinutes >= targetMinutes;

  let blockedReason: string | null = null;

  if (placement === null) {
    blockedReason = "Confirm your placement to see the approved hours gate.";
  } else if (targetMinutes === null) {
    blockedReason =
      "The school has not confirmed the hours target for this program.";
  } else if (!gateOpen) {
    blockedReason = `Official approved hours are ${requirementMinutesLabel(officialMinutes)} of ${requirementMinutesLabel(targetMinutes)}. Final requirements open when official hours reach ${requirementMinutesLabel(targetMinutes)}.`;
  }

  return {
    approvedMinutes,
    blockedReason,
    carryOverMinutes,
    gateOpen,
    officialMinutes,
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
    return "The evaluation form opens after your placement is cleared and approved hours reach the target.";
  }

  if (hours.targetMinutes === null) {
    return `The evaluation form opens after your school confirms the hours target. Official approved hours are ${requirementMinutesLabel(hours.officialMinutes)}.`;
  }

  return `The evaluation form opens after approved hours reach the target. Official approved hours are ${requirementMinutesLabel(hours.officialMinutes)} of ${requirementMinutesLabel(hours.targetMinutes)}.`;
};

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
  lockedReason: string | null;
  nextAction: RequirementNextAction | null;
  rawStatus: string | null;
  replacementReady: boolean;
  statusKey: RequirementStatusKey;
  statusLabel: string;
  template: RequirementTemplateView | null;
  templateLocked: boolean;
  templateLockedReason: string | null;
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
}): RequirementNextAction | null => {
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

const deriveRequirementCore = (
  requirement: RequirementFacts,
  placement: RequirementPlacementFacts | null,
  hours: RequirementHoursView,
  today: string
): DerivedRequirementCore => {
  const latestSubmission = requirement.submissions[0] ?? null;

  const versions = [...(latestSubmission?.versions ?? [])].toSorted(
    (left, right) => left.versionNo - right.versionNo
  );

  const latestVersion = versions.at(-1) ?? null;

  const currentVersion =
    versions.find((version) => version.isCurrent) ?? latestVersion;

  const rawStatus = latestSubmission?.status ?? null;

  const placementClosed =
    placement !== null && isClosedPlacement(placement.status);

  let statusKey: RequirementStatusKey;

  if (latestSubmission === null) {
    statusKey =
      placement === null ||
      (requirement.stage === "completion" && !hours.gateOpen)
        ? "not_yet_available"
        : "missing";
  } else if (latestSubmission.status === "pending_submission") {
    statusKey = currentVersion === null ? "missing" : "draft";
  } else if (isKnownSubmissionStatus(latestSubmission.status)) {
    statusKey = latestSubmission.status;
  } else {
    statusKey = "missing";
  }

  let replacementReady = false;

  if (
    statusKey === "needs_revision" &&
    latestSubmission !== null &&
    latestVersion !== null
  ) {
    replacementReady =
      latestSubmission.reviewedAt === null ||
      Date.parse(latestVersion.createdAt) >
        Date.parse(latestSubmission.reviewedAt);
  }

  let locked = false;
  let lockedReason: string | null = null;

  if (statusKey === "superseded") {
    locked = true;
    lockedReason = "This requirement was superseded.";
  } else if (statusKey === "waived") {
    locked = true;
    lockedReason = "This requirement was waived.";
  } else if (placement === null) {
    locked = true;
    lockedReason = "Requirements open after placement confirmation.";
  } else if (placementClosed) {
    locked = true;
    lockedReason = "This placement is closed. Records are read-only.";
  } else if (requirement.stage === "completion" && !hours.gateOpen) {
    locked = true;
    lockedReason =
      hours.blockedReason ??
      "Final requirements open when official approved hours reach the target.";
  }

  const late =
    requirement.deadline !== null &&
    today > requirement.deadline &&
    statusKey !== "submitted" &&
    statusKey !== "under_review" &&
    statusKey !== "approved" &&
    statusKey !== "superseded" &&
    statusKey !== "waived";

  const actionable = placement !== null && !placementClosed && !locked;

  const canUpload =
    actionable &&
    (statusKey === "missing" ||
      statusKey === "draft" ||
      statusKey === "needs_revision");

  const canReplace = canUpload && versions.length > 0;

  const canRemove =
    actionable &&
    ((statusKey === "draft" &&
      latestSubmission !== null &&
      latestSubmission.status === "pending_submission" &&
      latestSubmission.submittedAt === null) ||
      (statusKey === "needs_revision" && replacementReady));

  const canSubmit =
    actionable &&
    ((statusKey === "draft" && currentVersion !== null) ||
      (statusKey === "needs_revision" && replacementReady));

  let feedback: RequirementFeedbackView | null = null;

  if (latestSubmission !== null) {
    const feedbackText = latestSubmission.reviewFeedback?.trim() ?? "";
    const reviewerName = latestSubmission.reviewerName?.trim() ?? "";

    if (
      feedbackText.length > 0 ||
      latestSubmission.reviewedAt !== null ||
      reviewerName.length > 0
    ) {
      feedback = {
        reviewedAt: latestSubmission.reviewedAt,
        reviewerName: reviewerName.length > 0 ? reviewerName : null,
        text: feedbackText,
      };
    }
  }

  const templates = [...requirement.templates].toSorted(
    (left, right) => right.versionNo - left.versionNo
  );

  const templateVersions: RequirementTemplateView[] = templates.map(
    (template) => ({
      fileName: template.fileName,
      href: `/student/requirements/${requirement.slug}/template/${template.versionNo}`,
      publishedAt: template.publishedAt,
      ready: template.scanStatus === "clean",
      sizeBytes: template.sizeBytes,
      version: template.versionNo,
    })
  );

  const template = templateVersions.find((version) => version.ready) ?? null;
  const templateLocked = isPefRequirement(requirement) && !hours.gateOpen;

  const templateLockedReason = templateLocked
    ? pefLockedReason(placement, hours)
    : null;

  const approvedVersionId = latestSubmission?.approvedVersionId ?? null;

  const approvedVersion =
    approvedVersionId === null
      ? null
      : (versions.find((version) => version.id === approvedVersionId) ?? null);

  return {
    approvedVersion,
    canRemove,
    canReplace,
    canSubmit,
    canUpload,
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
    template,
    templateLocked,
    templateLockedReason,
    templateVersions,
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
    pattern: /(memorandum of agreement|\bmoa\b)/iu,
    slug: "moa",
  },
  {
    kind: "statement_of_co_responsibility",
    label: "Statement of Co-Responsibility (SCR)",
    pattern: /(co[- ]responsibility|\bscr\b)/iu,
    slug: "scr",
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

const toFolderItemView = (slot: FolderSlotState): InitialFolderItemView => ({
  feedback: slot.feedback,
  kind: slot.kind,
  label: slot.label,
  replacementReady: slot.replacementReady,
  requirementSlug: slot.requirementSlug,
  statusKey: slot.statusKey,
  statusLabel: slot.statusLabel,
});

const buildInitialFolder = (
  placement: RequirementPlacementFacts | null,
  derived: readonly {
    requirement: RequirementFacts;
    core: DerivedRequirementCore;
  }[]
): InitialFolderView => {
  const preDeployment = derived.filter(
    (entry) => entry.requirement.stage === "pre_deployment"
  );

  const used = new Set<string>();

  const slots: FolderSlotState[] = folderSlots.map((slot) => {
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
      return {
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
    }

    used.add(match.requirement.slug);

    const { core } = match;

    const ready =
      core.statusKey === "approved" ||
      core.statusKey === "submitted" ||
      core.statusKey === "under_review" ||
      core.statusKey === "draft" ||
      (core.statusKey === "needs_revision" && core.replacementReady);

    const needsSubmit =
      core.statusKey === "draft" ||
      (core.statusKey === "needs_revision" && core.replacementReady);

    return {
      feedback: core.feedback?.text ?? null,
      kind: slot.kind,
      label: slot.label,
      needsSubmit,
      ready,
      replacementReady: core.replacementReady,
      requirementSlug: match.requirement.slug,
      statusKey: core.statusKey,
      statusLabel: core.statusLabel,
    };
  });

  const closed = placement !== null && isClosedPlacement(placement.status);
  const readyCount = slots.filter((slot) => slot.ready).length;
  const allReady = slots.every((slot) => slot.ready);
  const anyNeedsSubmit = slots.some((slot) => slot.needsSubmit);

  const canSubmitFolder =
    placement !== null && !closed && allReady && anyNeedsSubmit;

  const blockedReasons: string[] = [];

  if (placement === null) {
    blockedReasons.push(
      "Confirm your placement before submitting the initial folder."
    );
  } else if (closed) {
    blockedReasons.push("This placement is closed. Records are read-only.");
  } else {
    for (const slot of slots) {
      if (slot.ready) {
        continue;
      }

      if (slot.requirementSlug === null || slot.statusKey === "missing") {
        blockedReasons.push(`${slot.label} is missing. Upload a draft first.`);
      } else if (slot.statusKey === "needs_revision") {
        blockedReasons.push(
          `${slot.label} needs a corrected file after the adviser's feedback.`
        );
      } else if (slot.statusKey === "superseded") {
        blockedReasons.push(`${slot.label} was superseded.`);
      } else if (slot.statusKey === "waived") {
        blockedReasons.push(`${slot.label} was waived.`);
      } else if (slot.statusKey === "rejected") {
        blockedReasons.push(
          `${slot.label} was rejected. Request a correction through Help and requests.`
        );
      } else {
        blockedReasons.push(
          `${slot.label} is not ready for folder submission.`
        );
      }
    }

    if (allReady && !anyNeedsSubmit) {
      blockedReasons.push(
        "All three initial documents are already submitted or approved."
      );
    }
  }

  const baseSummary = `${readyCount} of ${slots.length} initial documents are ready.`;

  const folderSummary = canSubmitFolder
    ? `${baseSummary} Submit the folder to send drafts and corrections for review.`
    : baseSummary;

  return {
    blockedReasons,
    canSubmitFolder,
    folderSummary,
    items: slots.map(toFolderItemView),
    missingLabels: slots
      .filter((slot) => !slot.ready)
      .map((slot) => slot.label),
    readyCount,
    total: slots.length,
  };
};

export const buildRequirementsList = (input: {
  facts: StudentRequirementsFacts;
  today: string;
}): RequirementsListView => {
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
}): RequirementDetailView | null => {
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

  return {
    acceptedMimeTypes: profile.acceptedMimeTypes,
    allowedFormats: profile.allowedFormats,
    allowedFormatsLabel: profile.allowedFormatsLabel,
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
    submittedAt: core.latestSubmission?.submittedAt ?? null,
    template: core.template,
    templateLocked: core.templateLocked,
    templateLockedReason: core.templateLockedReason,
    templateVersions: core.templateVersions,
    versions: core.versions,
  };
};
