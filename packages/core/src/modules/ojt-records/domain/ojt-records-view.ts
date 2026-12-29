import { startOfWeekDateOnly } from "./time-calendar";

export type OjtPlacementStatusKey =
  | "pending_requirements"
  | "pending_deployment"
  | "active"
  | "inactive"
  | "pending_completion_review"
  | "completed"
  | "cancelled"
  | "terminated"
  | "unknown";

export const ojtPlacementStatusKeys = [
  "pending_requirements",
  "pending_deployment",
  "active",
  "inactive",
  "pending_completion_review",
  "completed",
  "cancelled",
  "terminated",
  "unknown",
] as const;

export const ojtPlacementStatusLabels: Record<OjtPlacementStatusKey, string> = {
  active: "Active",
  cancelled: "Cancelled",
  completed: "Completed",
  inactive: "On hold",
  pending_completion_review: "Pending completion review",
  pending_deployment: "Awaiting clearance",
  pending_requirements: "Pending requirements",
  terminated: "Terminated",
  unknown: "Placement",
};

const ongoingPlacementStatuses = new Set<OjtPlacementStatusKey>([
  "pending_requirements",
  "pending_deployment",
  "active",
  "inactive",
  "pending_completion_review",
]);

export type OjtTimeRecordStatusKey =
  | "draft"
  | "submitted"
  | "needs_revision"
  | "approved"
  | "rejected"
  | "voided"
  | "unknown";

export const ojtTimeRecordStatusLabels: Record<OjtTimeRecordStatusKey, string> =
  {
    approved: "Approved",
    draft: "Draft",
    needs_revision: "Needs revision",
    rejected: "Rejected",
    submitted: "Submitted for review",
    unknown: "Recorded",
    voided: "Voided",
  };

export type OjtWeeklyReportStatusKey =
  | "draft"
  | "submitted"
  | "needs_revision"
  | "approved"
  | "rejected"
  | "none";

export const ojtWeeklyReportStatusLabels: Record<
  OjtWeeklyReportStatusKey,
  string
> = {
  approved: "Approved",
  draft: "Draft",
  needs_revision: "Needs revision",
  none: "No weekly report",
  rejected: "Rejected",
  submitted: "Submitted for review",
};

export interface OjtTimeRecordFacts {
  breakMinutes: number;
  createdAt: string;
  id: string;
  renderedMinutes: number | null;
  reviewReason: string | null;
  reviewedAt: string | null;
  revisionOf: {
    renderedMinutes: number | null;
    reviewReason: string | null;
    slug: string;
    status: string;
    workDate: string;
  } | null;
  slug: string;
  status: string;
  submittedAt: string | null;
  timeIn: string;
  timeOut: string;
  workDate: string;
}

interface OjtDocumentFileFacts {
  documentId: string;
  fileName: string;
  sizeBytes: number;
}

export interface OjtWeeklyReportFacts {
  hasFile: boolean;
  reviewFeedback: string | null;
  reviewedAt: string | null;
  slug: string;
  status: string;
  submittedAt: string | null;
  supportingFile: OjtDocumentFileFacts | null;
  weekEndDate: string;
  weekStartDate: string;
}

export interface OjtLinkedPlacementFacts {
  companyName: string;
  officialCompletionDate: string | null;
  officialStartDate: string | null;
  positionTitle: string;
  slug: string;
  status: string;
}

export interface OjtPlacementChangeFacts {
  carryOverMinutesApproved: number | null;
  createdAt: string;
  decidedAt: string | null;
  id: string;
  placement: OjtLinkedPlacementFacts;
  reason: string;
  requestedByName: string | null;
  requestType: string;
  resultingPlacement: OjtLinkedPlacementFacts | null;
  reviewerName: string | null;
  slug: string;
  status: string;
}

export interface OjtPlacementOverviewFacts {
  credit?: { officialMinutes: number; progressPercent: number | null };
  adviserName: string;
  approvedMinutes: number;
  carryOverMinutes: number;
  companyName: string;
  completedAt: string | null;
  confirmedAt: string;
  deployedAt: string | null;
  endReason: string | null;
  endedAt: string | null;
  id: string;
  officialCompletionDate: string | null;
  officialStartDate: string | null;
  pendingMinutes: number;
  positionTitle: string;
  programCode: string;
  programName: string;
  requiredHoursSnapshot: number;
  sectionName: string | null;
  slug: string;
  source: "portal" | "external";
  status: string;
}

export interface OjtRecordsOverviewFacts {
  placements: OjtPlacementOverviewFacts[];
  studentName: string;
}

interface OjtDocumentSubmissionFacts {
  approvedFile: OjtDocumentFileFacts | null;
  currentFile: OjtDocumentFileFacts | null;
  feedback: string | null;
  id: string;
  isRequired: boolean;
  requirementName: string;
  requirementSlug: string;
  reviewedAt: string | null;
  stage: string;
  status: string;
  submittedAt: string | null;
}

export interface OjtRecordsDetailFacts extends OjtPlacementOverviewFacts {
  certificateReceipt: { certifiedHours: number; receivedAt: string } | null;
  changeRequests: OjtPlacementChangeFacts[];
  documentSubmissions: OjtDocumentSubmissionFacts[];
  priorPlacements: OjtPlacementOverviewFacts[];
  schedule: string | null;
  studentName: string;
  supervisorContact: string | null;
  supervisorName: string | null;
  timeRecords: OjtTimeRecordFacts[];
  weeklyReports: OjtWeeklyReportFacts[];
  workArrangement: string | null;
  workLocation: string | null;
}

export interface OjtHoursSummary {
  approvedMinutes: number;
  carryOverMinutes: number;
  excessMinutes: number;
  officialMinutes: number;
  pendingMinutes: number;
  progressPercent: number | null;
  remainingMinutes: number | null;
  targetMinutes: number | null;
}

export type OjtCompletionState =
  | "completed"
  | "ended"
  | "no_target"
  | "target_reached"
  | "below_target";

export interface OjtCompletionSummary {
  completed: boolean;
  completedAt: string | null;
  detail: string;
  label: string;
  note: string;
  officialCompletionDate: string | null;
  remainingMinutes: number | null;
  state: OjtCompletionState;
  targetReached: boolean;
}

export interface OjtPlacementRecordRowView {
  adviserName: string;
  carryOverMinutes: number;
  companyName: string;
  completedAt: string | null;
  completion: OjtCompletionSummary;
  confirmedAt: string;
  deployedAt: string | null;
  endReason: string | null;
  endedAt: string | null;
  excessMinutes: number;
  href: string;
  hours: OjtHoursSummary;
  isCurrent: boolean;
  isOngoing: boolean;
  officialCompletionDate: string | null;
  officialStartDate: string | null;
  positionTitle: string;
  programCode: string;
  programName: string;
  requiredHoursSnapshot: number;
  sectionName: string | null;
  slug: string;
  source: "portal" | "external";
  sourceLabel: string;
  status: string;
  statusKey: OjtPlacementStatusKey;
  statusLabel: string;
}

export interface OjtRecordsListView {
  completion: OjtCompletionSummary | null;
  current: OjtPlacementRecordRowView | null;
  history: OjtPlacementRecordRowView[];
  hours: OjtHoursSummary | null;
  note: string;
  placements: OjtPlacementRecordRowView[];
  studentName: string;
}

export interface OjtDailyRecordView {
  breakMinutes: number;
  counted: boolean;
  id: string;
  isCorrection: boolean;
  renderedMinutes: number | null;
  reviewReason: string | null;
  reviewedAt: string | null;
  revisedFromDate: string | null;
  revisedFromSlug: string | null;
  slug: string;
  statusKey: OjtTimeRecordStatusKey;
  statusLabel: string;
  submittedAt: string | null;
  timeIn: string;
  timeOut: string;
  workDate: string;
}

interface OjtEvidenceFileView {
  documentId: string;
  fileName: string;
  href: string;
  sizeBytes: number;
}

interface OjtFinalEvidenceView {
  feedback: string | null;
  file: OjtEvidenceFileView | null;
  isRequired: boolean;
  requirementName: string;
  requirementSlug: string;
  requirementsHref: string;
  reviewedAt: string | null;
  stage: string;
  stageLabel: string;
  statusKey: string;
  statusLabel: string;
  submittedAt: string | null;
}

interface OjtCertificateView {
  documentId: string;
  feedback: string | null;
  fileName: string;
  href: string;
  reviewedAt: string | null;
  statusLabel: string;
}

interface OjtSignedFileView {
  documentId: string;
  fileName: string;
  href: string;
  kindLabel: "Weekly report" | "Requirement evidence";
  sizeBytes: number;
  statusLabel: string;
  title: string;
}

export interface OjtWeekView {
  approvedCount: number;
  approvedMinutes: number;
  excludedCount: number;
  excludedMinutes: number;
  pendingCount: number;
  pendingMinutes: number;
  reportFeedback: string | null;
  reportFile: OjtEvidenceFileView | null;
  reportSlug: string | null;
  reportStatusKey: OjtWeeklyReportStatusKey;
  reportStatusLabel: string;
  totalCount: number;
  weekEndDate: string;
  weekNumber: number;
  weekStartDate: string;
}

export interface OjtCorrectionView {
  original: {
    renderedMinutes: number | null;
    reviewReason: string | null;
    slug: string;
    statusKey: OjtTimeRecordStatusKey;
    statusLabel: string;
    workDate: string;
  };
  replacement: {
    renderedMinutes: number | null;
    reviewReason: string | null;
    reviewedAt: string | null;
    slug: string;
    statusKey: OjtTimeRecordStatusKey;
    statusLabel: string;
    submittedAt: string | null;
    workDate: string;
  };
}

export interface OjtLinkedPlacementView {
  companyName: string;
  href: string;
  officialCompletionDate: string | null;
  officialStartDate: string | null;
  positionTitle: string;
  slug: string;
  statusKey: OjtPlacementStatusKey;
  statusLabel: string;
}

export interface OjtCarryOverView {
  decidedAt: string | null;
  direction: "in" | "out";
  key: string;
  minutes: number;
  reason: string | null;
  relatedPlacement: OjtLinkedPlacementView | null;
  requestLabel: string | null;
  requestSlug: string | null;
  reviewerName: string | null;
  statusLabel: string;
}

export interface OjtPlacementChangeView {
  carryOverMinutesApproved: number | null;
  createdAt: string;
  decidedAt: string | null;
  direction: "on_this" | "into_this" | "both";
  placement: OjtLinkedPlacementView;
  reason: string;
  requestedByName: string | null;
  requestLabel: string;
  requestType: string;
  resultingPlacement: OjtLinkedPlacementView | null;
  reviewerName: string | null;
  slug: string;
  statusLabel: string;
  typeLabel: string;
}

export interface OjtRecordsDetailView {
  carryOvers: OjtCarryOverView[];
  certificate: OjtCertificateView | null;
  certificateReceipt: {
    certifiedHours: number;
    receivedAt: string;
    satisfied: boolean;
  } | null;
  changes: OjtPlacementChangeView[];
  completedAt: string | null;
  completion: OjtCompletionSummary;
  confirmedAt: string;
  corrections: OjtCorrectionView[];
  dailyRecords: OjtDailyRecordView[];
  deployedAt: string | null;
  endReason: string | null;
  endedAt: string | null;
  exportCsvHref: string;
  exportPrintHref: string;
  finalEvidence: OjtFinalEvidenceView[];
  hours: OjtHoursSummary;
  note: string;
  placement: OjtPlacementRecordRowView;
  priorPlacements: OjtPlacementRecordRowView[];
  readOnlyNote: string | null;
  schedule: string | null;
  signedFiles: OjtSignedFileView[];
  studentName: string;
  supervisorContact: string | null;
  supervisorName: string | null;
  weeks: OjtWeekView[];
  workArrangement: string | null;
  workLocation: string | null;
}

const completionNote =
  "Reaching the target unlocks completion requirements only. It does not issue the certificate. Final approval still requires your adviser. This school summary is separate from any company-issued certificate.";

const isPlacementStatusKey = (value: string): value is OjtPlacementStatusKey =>
  ojtPlacementStatusKeys.some((candidate) => candidate === value);

export const ojtPlacementStatusKeyOf = (value: string) =>
  isPlacementStatusKey(value) ? value : "unknown";

const timeRecordStatusKeys: readonly OjtTimeRecordStatusKey[] = [
  "draft",
  "submitted",
  "needs_revision",
  "approved",
  "rejected",
  "voided",
];

const isTimeRecordStatusKey = (
  value: string
): value is OjtTimeRecordStatusKey =>
  timeRecordStatusKeys.some((candidate) => candidate === value);

export const ojtTimeRecordStatusKeyOf = (value: string) =>
  isTimeRecordStatusKey(value) ? value : "unknown";

const weeklyReportStatusKeys: readonly OjtWeeklyReportStatusKey[] = [
  "approved",
  "submitted",
  "needs_revision",
  "rejected",
  "draft",
];

const weeklyReportStatusKeyOf = (value: string) =>
  weeklyReportStatusKeys.find((candidate) => candidate === value) ?? "none";

const isOngoing = (statusKey: OjtPlacementStatusKey) =>
  ongoingPlacementStatuses.has(statusKey);

export const ojtMinutesText = (minutes: number) => {
  const whole = Math.max(0, Math.round(minutes));
  const hours = Math.floor(whole / 60);
  const rest = whole % 60;

  if (hours === 0) {
    return `${rest} min`;
  }

  return rest === 0 ? `${hours} h` : `${hours} h ${rest} min`;
};

const dateText = (key: string | null) => {
  if (key === null) {
    return "not recorded";
  }

  const date = new Date(`${key}T00:00:00.000Z`);

  if (Number.isNaN(date.getTime())) {
    return key;
  }

  return new Intl.DateTimeFormat("en-PH", {
    day: "numeric",
    month: "short",
    timeZone: "UTC",
    year: "numeric",
  }).format(date);
};

const dateTimeText = (value: string | null) => {
  if (value === null) {
    return "not recorded";
  }

  const date = new Date(value);

  if (Number.isNaN(date.getTime())) {
    return "not recorded";
  }

  return new Intl.DateTimeFormat("en-PH", {
    day: "numeric",
    hour: "numeric",
    minute: "2-digit",
    month: "short",
    timeZone: "Asia/Manila",
    year: "numeric",
  }).format(date);
};

const dateFromKey = (key: string) => new Date(`${key}T00:00:00.000Z`);

const dateKeyOfDate = (date: Date) => date.toISOString().slice(0, 10);

const shiftDateKey = (key: string, days: number) => {
  const date = dateFromKey(key);

  date.setUTCDate(date.getUTCDate() + days);

  return dateKeyOfDate(date);
};

const deriveHours = (input: {
  credit?: OjtPlacementOverviewFacts["credit"];
  approvedMinutes: number;
  carryOverMinutes: number;
  pendingMinutes: number;
  requiredHoursSnapshot: number;
}) => {
  const targetMinutes =
    input.requiredHoursSnapshot > 0 ? input.requiredHoursSnapshot * 60 : null;

  const officialMinutes =
    input.credit?.officialMinutes ??
    input.approvedMinutes + input.carryOverMinutes;

  const remainingMinutes =
    targetMinutes === null
      ? null
      : Math.max(0, targetMinutes - officialMinutes);

  const excessMinutes =
    targetMinutes === null ? 0 : Math.max(0, officialMinutes - targetMinutes);

  const progressPercent =
    targetMinutes === null
      ? null
      : Math.min(100, Math.round((officialMinutes / targetMinutes) * 100));

  return {
    approvedMinutes: input.approvedMinutes,
    carryOverMinutes: input.carryOverMinutes,
    excessMinutes,
    officialMinutes,
    pendingMinutes: input.pendingMinutes,
    progressPercent: input.credit?.progressPercent ?? progressPercent,
    remainingMinutes,
    targetMinutes,
  } satisfies OjtHoursSummary;
};

const deriveCompletion = (input: {
  completedAt: string | null;
  hours: OjtHoursSummary;
  officialCompletionDate: string | null;
  statusKey: OjtPlacementStatusKey;
}) => {
  const targetReached =
    input.hours.targetMinutes !== null &&
    input.hours.officialMinutes >= input.hours.targetMinutes;

  const completed = input.statusKey === "completed";

  if (completed) {
    return {
      completed: true,
      completedAt: input.completedAt,
      detail: `Official completion date: ${input.officialCompletionDate === null ? "Not recorded" : dateText(input.officialCompletionDate)}. Adviser decision recorded: ${input.completedAt === null ? "Not recorded" : dateTimeText(input.completedAt)}.`,
      label: "Completed",
      note: completionNote,
      officialCompletionDate: input.officialCompletionDate,
      remainingMinutes: input.hours.remainingMinutes,
      state: "completed",
      targetReached,
    } satisfies OjtCompletionSummary;
  }

  if (input.statusKey === "cancelled" || input.statusKey === "terminated") {
    return {
      completed: false,
      completedAt: input.completedAt,
      detail: `This placement ended before completion. Official hours: ${ojtMinutesText(input.hours.officialMinutes)}.`,
      label: ojtPlacementStatusLabels[input.statusKey],
      note: completionNote,
      officialCompletionDate: input.officialCompletionDate,
      remainingMinutes: input.hours.remainingMinutes,
      state: "ended",
      targetReached,
    } satisfies OjtCompletionSummary;
  }

  if (input.hours.targetMinutes === null) {
    return {
      completed: false,
      completedAt: input.completedAt,
      detail:
        "The hours target is not set for this placement. Completion requirements stay locked.",
      label: "Target not set",
      note: completionNote,
      officialCompletionDate: input.officialCompletionDate,
      remainingMinutes: null,
      state: "no_target",
      targetReached,
    } satisfies OjtCompletionSummary;
  }

  if (targetReached) {
    const pendingReview = input.statusKey === "pending_completion_review";

    return {
      completed: false,
      completedAt: input.completedAt,
      detail: pendingReview
        ? "Approved hours reached the target and final completion requirements are under review."
        : "Approved hours reached the target. Completion requirements are unlocked. Final approval still requires your adviser.",
      label: pendingReview ? "Pending completion review" : "Target reached",
      note: completionNote,
      officialCompletionDate: input.officialCompletionDate,
      remainingMinutes: input.hours.remainingMinutes,
      state: "target_reached",
      targetReached,
    } satisfies OjtCompletionSummary;
  }

  return {
    completed: false,
    completedAt: input.completedAt,
    detail: `${ojtMinutesText(input.hours.remainingMinutes ?? 0)} remain before completion requirements unlock.`,
    label: "In progress",
    note: completionNote,
    officialCompletionDate: input.officialCompletionDate,
    remainingMinutes: input.hours.remainingMinutes,
    state: "below_target",
    targetReached,
  } satisfies OjtCompletionSummary;
};

const deriveRow = (facts: OjtPlacementOverviewFacts, isCurrent: boolean) => {
  const statusKey = ojtPlacementStatusKeyOf(facts.status);
  const hours = deriveHours(facts);

  const completion = deriveCompletion({
    completedAt: facts.completedAt,
    hours,
    officialCompletionDate: facts.officialCompletionDate,
    statusKey,
  });

  return {
    adviserName: facts.adviserName,
    carryOverMinutes: facts.carryOverMinutes,
    companyName: facts.companyName,
    completedAt: facts.completedAt,
    completion,
    confirmedAt: facts.confirmedAt,
    deployedAt: facts.deployedAt,
    endReason: facts.endReason,
    endedAt: facts.endedAt,
    excessMinutes: hours.excessMinutes,
    href: `/student/records/${encodeURIComponent(facts.slug)}`,
    hours,
    isCurrent,
    isOngoing: isOngoing(statusKey),
    officialCompletionDate: facts.officialCompletionDate,
    officialStartDate: facts.officialStartDate,
    positionTitle: facts.positionTitle,
    programCode: facts.programCode,
    programName: facts.programName,
    requiredHoursSnapshot: facts.requiredHoursSnapshot,
    sectionName: facts.sectionName,
    slug: facts.slug,
    source: facts.source,
    sourceLabel:
      facts.source === "external" ? "External placement" : "Portal placement",
    status: facts.status,
    statusKey,
    statusLabel: ojtPlacementStatusLabels[statusKey],
  } satisfies OjtPlacementRecordRowView;
};

const requestTypeLabels = new Map<string, string>([
  ["cancellation", "Cancellation"],
  ["detail_correction", "Detail correction"],
  ["termination", "Termination"],
  ["transfer", "Transfer"],
]);

const requestStatusLabels = new Map<string, string>([
  ["approved", "Approved"],
  ["cancelled", "Cancelled"],
  ["pending", "Pending"],
  ["rejected", "Rejected"],
  ["under_review", "Under review"],
]);

const requestTypeLabel = (value: string) =>
  requestTypeLabels.get(value) ?? "Placement request";

const requestStatusLabel = (value: string) =>
  requestStatusLabels.get(value) ?? "Recorded";

const linkedViewOf = (placement: OjtLinkedPlacementFacts) => {
  const statusKey = ojtPlacementStatusKeyOf(placement.status);

  return {
    companyName: placement.companyName,
    href: `/student/records/${encodeURIComponent(placement.slug)}`,
    officialCompletionDate: placement.officialCompletionDate,
    officialStartDate: placement.officialStartDate,
    positionTitle: placement.positionTitle,
    slug: placement.slug,
    statusKey,
    statusLabel: ojtPlacementStatusLabels[statusKey],
  };
};

type DocumentSubmissionStatusKey =
  | "draft"
  | "submitted"
  | "under_review"
  | "needs_revision"
  | "rejected"
  | "approved"
  | "superseded"
  | "waived"
  | "missing";

const documentSubmissionStatusKeyOf = (status: string, hasFile: boolean) => {
  if (status === "approved") {
    return "approved";
  }

  if (status === "needs_revision") {
    return "needs_revision";
  }

  if (status === "rejected") {
    return "rejected";
  }

  if (status === "submitted") {
    return "submitted";
  }

  if (status === "under_review") {
    return "under_review";
  }

  if (status === "superseded") {
    return "superseded";
  }

  if (status === "waived") {
    return "waived";
  }

  if (status === "pending_submission") {
    return hasFile ? "draft" : "missing";
  }

  return "missing";
};

const documentSubmissionStatusLabels: Record<
  DocumentSubmissionStatusKey,
  string
> = {
  approved: "Approved",
  draft: "Draft",
  missing: "Missing",
  needs_revision: "Needs revision",
  rejected: "Rejected",
  submitted: "Submitted",
  superseded: "Superseded",
  under_review: "Under review",
  waived: "Waived",
};

const requirementStageOrder = new Map<string, number>([
  ["completion", 2],
  ["during", 1],
  ["pre_deployment", 0],
]);

const requirementStageLabelsByKey = new Map<string, string>([
  ["completion", "Final requirements"],
  ["during", "During OJT"],
  ["pre_deployment", "Initial requirements"],
]);

const evidenceFileViewOf = (file: OjtDocumentFileFacts | null) =>
  file === null
    ? null
    : {
        documentId: file.documentId,
        fileName: file.fileName,
        href: `/student/files/${encodeURIComponent(file.documentId)}`,
        sizeBytes: file.sizeBytes,
      };

const deriveFinalEvidence = (
  submissions: readonly OjtDocumentSubmissionFacts[]
) =>
  submissions
    .map((submission) => {
      const file = submission.approvedFile ?? submission.currentFile;

      const statusKey = documentSubmissionStatusKeyOf(
        submission.status,
        file !== null
      );

      return {
        feedback: submission.feedback,
        file: evidenceFileViewOf(file),
        isRequired: submission.isRequired,
        requirementName: submission.requirementName,
        requirementSlug: submission.requirementSlug,
        requirementsHref: `/student/requirements/${encodeURIComponent(submission.requirementSlug)}`,
        reviewedAt: submission.reviewedAt,
        stage: submission.stage,
        stageLabel:
          requirementStageLabelsByKey.get(submission.stage) ?? "Requirements",
        statusKey,
        statusLabel: documentSubmissionStatusLabels[statusKey],
        submittedAt: submission.submittedAt,
      };
    })
    .toSorted((left, right) => {
      const stageDiff =
        (requirementStageOrder.get(left.stage) ?? 99) -
        (requirementStageOrder.get(right.stage) ?? 99);

      if (stageDiff !== 0) {
        return stageDiff;
      }

      const nameDiff = left.requirementName.localeCompare(
        right.requirementName
      );

      return nameDiff === 0
        ? left.requirementSlug.localeCompare(right.requirementSlug)
        : nameDiff;
    });

const deriveCertificate = (finalEvidence: readonly OjtFinalEvidenceView[]) => {
  const certificate = finalEvidence.find(
    (row) =>
      row.requirementSlug.startsWith("certificate-of-completion") ||
      row.requirementName.toLowerCase().includes("certificate of completion")
  );

  if (certificate === undefined || certificate.file === null) {
    return null;
  }

  return {
    documentId: certificate.file.documentId,
    feedback: certificate.feedback,
    fileName: certificate.file.fileName,
    href: certificate.file.href,
    reviewedAt: certificate.reviewedAt,
    statusLabel: certificate.statusLabel,
  };
};

const deriveSignedFiles = (input: {
  finalEvidence: readonly OjtFinalEvidenceView[];
  weeks: readonly OjtWeekView[];
}) => {
  const weeklyFiles = input.weeks.flatMap((week) =>
    week.reportFile === null
      ? []
      : [
          {
            documentId: week.reportFile.documentId,
            fileName: week.reportFile.fileName,
            href: week.reportFile.href,
            kindLabel: "Weekly report" as const,
            sizeBytes: week.reportFile.sizeBytes,
            statusLabel: week.reportStatusLabel,
            title: `Week ${week.weekNumber} · Week of ${dateText(week.weekStartDate)}`,
          },
        ]
  );

  const evidenceFiles = input.finalEvidence.flatMap((row) =>
    row.file === null
      ? []
      : [
          {
            documentId: row.file.documentId,
            fileName: row.file.fileName,
            href: row.file.href,
            kindLabel: "Requirement evidence" as const,
            sizeBytes: row.file.sizeBytes,
            statusLabel: row.statusLabel,
            title: row.requirementName,
          },
        ]
  );

  return [...weeklyFiles, ...evidenceFiles];
};

const readOnlyNoteOf = (statusKey: OjtPlacementStatusKey) => {
  if (statusKey === "completed") {
    return "This placement is completed. Records are read-only.";
  }

  if (statusKey === "cancelled") {
    return "This placement is cancelled. Records are read-only.";
  }

  if (statusKey === "terminated") {
    return "This placement is terminated. Records are read-only.";
  }

  return null;
};

const deriveWeeks = (input: {
  officialStartDate: string | null;
  timeRecords: readonly OjtTimeRecordFacts[];
  weeklyReports: readonly OjtWeeklyReportFacts[];
}) => {
  const reportByWeek = new Map(
    input.weeklyReports.map((report) => [report.weekStartDate, report])
  );

  const weekFacts = new Map<
    string,
    {
      approvedCount: number;
      approvedMinutes: number;
      excludedCount: number;
      excludedMinutes: number;
      pendingCount: number;
      pendingMinutes: number;
      totalCount: number;
    }
  >();

  for (const record of input.timeRecords) {
    const weekStart = startOfWeekDateOnly(record.workDate);

    const current = weekFacts.get(weekStart) ?? {
      approvedCount: 0,
      approvedMinutes: 0,
      excludedCount: 0,
      excludedMinutes: 0,
      pendingCount: 0,
      pendingMinutes: 0,
      totalCount: 0,
    };

    const minutes = record.renderedMinutes ?? 0;

    current.totalCount += 1;

    if (record.status === "approved") {
      current.approvedCount += 1;
      current.approvedMinutes += minutes;
    } else if (record.status === "submitted") {
      current.pendingCount += 1;
      current.pendingMinutes += minutes;
    } else {
      current.excludedCount += 1;
      current.excludedMinutes += minutes;
    }

    weekFacts.set(weekStart, current);
  }

  const weekStarts = [...weekFacts.keys()].toSorted();

  const anchorStart =
    input.officialStartDate === null
      ? (weekStarts[0] ?? null)
      : startOfWeekDateOnly(input.officialStartDate);

  const anchorTime =
    anchorStart === null ? 0 : dateFromKey(anchorStart).getTime();

  return weekStarts.map((weekStartKey) => {
    const facts = weekFacts.get(weekStartKey) ?? {
      approvedCount: 0,
      approvedMinutes: 0,
      excludedCount: 0,
      excludedMinutes: 0,
      pendingCount: 0,
      pendingMinutes: 0,
      totalCount: 0,
    };

    const report = reportByWeek.get(weekStartKey) ?? null;

    const reportStatusKey =
      report === null ? "none" : weeklyReportStatusKeyOf(report.status);

    const reportFile = report?.supportingFile
      ? {
          documentId: report.supportingFile.documentId,
          fileName: report.supportingFile.fileName,
          href: `/student/files/${encodeURIComponent(report.supportingFile.documentId)}`,
          sizeBytes: report.supportingFile.sizeBytes,
        }
      : null;

    const weekNumber =
      anchorStart === null
        ? 1
        : Math.max(
            1,
            Math.floor(
              (dateFromKey(weekStartKey).getTime() - anchorTime) /
                (7 * 86_400_000)
            ) + 1
          );

    return {
      approvedCount: facts.approvedCount,
      approvedMinutes: facts.approvedMinutes,
      excludedCount: facts.excludedCount,
      excludedMinutes: facts.excludedMinutes,
      pendingCount: facts.pendingCount,
      pendingMinutes: facts.pendingMinutes,
      reportFeedback: report?.reviewFeedback ?? null,
      reportFile,
      reportSlug: report?.slug ?? null,
      reportStatusKey,
      reportStatusLabel: ojtWeeklyReportStatusLabels[reportStatusKey],
      totalCount: facts.totalCount,
      weekEndDate: report?.weekEndDate ?? shiftDateKey(weekStartKey, 6),
      weekNumber,
      weekStartDate: weekStartKey,
    };
  });
};

const deriveDailyRecords = (timeRecords: readonly OjtTimeRecordFacts[]) =>
  [...timeRecords]
    .toSorted((left, right) => {
      const dateDiff = right.workDate.localeCompare(left.workDate);

      if (dateDiff !== 0) {
        return dateDiff;
      }

      return right.timeIn.localeCompare(left.timeIn);
    })
    .map((record) => {
      const statusKey = ojtTimeRecordStatusKeyOf(record.status);

      return {
        breakMinutes: record.breakMinutes,
        counted: statusKey === "approved",
        id: record.id,
        isCorrection: record.revisionOf !== null,
        renderedMinutes: record.renderedMinutes,
        reviewReason: record.reviewReason,
        reviewedAt: record.reviewedAt,
        revisedFromDate: record.revisionOf?.workDate ?? null,
        revisedFromSlug: record.revisionOf?.slug ?? null,
        slug: record.slug,
        statusKey,
        statusLabel: ojtTimeRecordStatusLabels[statusKey],
        submittedAt: record.submittedAt,
        timeIn: record.timeIn,
        timeOut: record.timeOut,
        workDate: record.workDate,
      };
    });

const deriveCorrections = (timeRecords: readonly OjtTimeRecordFacts[]) =>
  timeRecords
    .flatMap((record) => {
      if (record.revisionOf === null) {
        return [];
      }

      const originalStatusKey = ojtTimeRecordStatusKeyOf(
        record.revisionOf.status
      );

      const replacementStatusKey = ojtTimeRecordStatusKeyOf(record.status);

      return [
        {
          original: {
            renderedMinutes: record.revisionOf.renderedMinutes,
            reviewReason: record.revisionOf.reviewReason,
            slug: record.revisionOf.slug,
            statusKey: originalStatusKey,
            statusLabel: ojtTimeRecordStatusLabels[originalStatusKey],
            workDate: record.revisionOf.workDate,
          },
          replacement: {
            renderedMinutes: record.renderedMinutes,
            reviewReason: record.reviewReason,
            reviewedAt: record.reviewedAt,
            slug: record.slug,
            statusKey: replacementStatusKey,
            statusLabel: ojtTimeRecordStatusLabels[replacementStatusKey],
            submittedAt: record.submittedAt,
            workDate: record.workDate,
          },
        },
      ];
    })
    .toSorted((left, right) => {
      const dateDiff = right.replacement.workDate.localeCompare(
        left.replacement.workDate
      );

      return dateDiff === 0
        ? right.replacement.slug.localeCompare(left.replacement.slug)
        : dateDiff;
    });

const deriveChanges = (input: {
  changeRequests: readonly OjtPlacementChangeFacts[];
  placementSlug: string;
}) =>
  input.changeRequests.map((request) => {
    const onThis = request.placement.slug === input.placementSlug;
    const intoThis = request.resultingPlacement?.slug === input.placementSlug;

    let direction: "on_this" | "into_this" | "both" = "on_this";

    if (intoThis) {
      direction = onThis ? "both" : "into_this";
    }

    return {
      carryOverMinutesApproved: request.carryOverMinutesApproved,
      createdAt: request.createdAt,
      decidedAt: request.decidedAt,
      direction,
      placement: linkedViewOf(request.placement),
      reason: request.reason,
      requestedByName: request.requestedByName,
      requestLabel: requestTypeLabel(request.requestType),
      requestType: request.requestType,
      resultingPlacement:
        request.resultingPlacement === null
          ? null
          : linkedViewOf(request.resultingPlacement),
      reviewerName: request.reviewerName,
      slug: request.slug,
      statusLabel: requestStatusLabel(request.status),
      typeLabel: requestTypeLabel(request.requestType),
    } satisfies OjtPlacementChangeView;
  });

const carryOverRelatedPlacementOf = (
  request: OjtPlacementChangeFacts,
  intoThis: boolean
) => {
  if (intoThis) {
    return linkedViewOf(request.placement);
  }

  if (request.resultingPlacement === null) {
    return null;
  }

  return linkedViewOf(request.resultingPlacement);
};

const carryOverRowOf = (
  request: OjtPlacementChangeFacts,
  minutes: number,
  intoThis: boolean
) =>
  ({
    decidedAt: request.decidedAt,
    direction: intoThis ? "in" : "out",
    key: `carry-${request.slug}`,
    minutes,
    reason: request.reason,
    relatedPlacement: carryOverRelatedPlacementOf(request, intoThis),
    requestLabel: requestTypeLabel(request.requestType),
    requestSlug: request.slug,
    reviewerName: request.reviewerName,
    statusLabel: requestStatusLabel(request.status),
  }) satisfies OjtCarryOverView;

const deriveCarryOvers = (input: {
  carryOverMinutes: number;
  changeRequests: readonly OjtPlacementChangeFacts[];
  placementSlug: string;
}) => {
  const rows: OjtCarryOverView[] = [];
  let hasIncoming = false;

  for (const request of input.changeRequests) {
    const minutes = request.carryOverMinutesApproved;

    if (minutes === null || minutes <= 0) {
      continue;
    }

    const intoThis = request.resultingPlacement?.slug === input.placementSlug;
    const onThis = request.placement.slug === input.placementSlug;

    if (!intoThis && !onThis) {
      continue;
    }

    if (intoThis) {
      hasIncoming = true;
    }

    rows.push(carryOverRowOf(request, minutes, intoThis));
  }

  if (input.carryOverMinutes > 0 && !hasIncoming) {
    rows.unshift({
      decidedAt: null,
      direction: "in",
      key: `carry-recorded-${input.placementSlug}`,
      minutes: input.carryOverMinutes,
      reason: null,
      relatedPlacement: null,
      requestLabel: null,
      requestSlug: null,
      reviewerName: null,
      statusLabel: "Recorded on placement",
    } satisfies OjtCarryOverView);
  }

  return rows.toSorted((left, right) => {
    if (left.direction !== right.direction) {
      return left.direction === "in" ? -1 : 1;
    }

    return (right.decidedAt ?? "").localeCompare(left.decidedAt ?? "");
  });
};

export const deriveOjtRecordsListView = (facts: OjtRecordsOverviewFacts) => {
  const rows = facts.placements.map((placement) => deriveRow(placement, false));

  const currentIndex = facts.placements.findIndex((placement) =>
    isOngoing(ojtPlacementStatusKeyOf(placement.status))
  );

  let focusIndex = currentIndex;

  if (currentIndex === -1) {
    focusIndex = rows.length > 0 ? 0 : -1;
  }

  const placements = rows.map((row, index) => ({
    ...row,
    isCurrent: index === focusIndex,
  }));

  const current = focusIndex >= 0 ? (placements[focusIndex] ?? null) : null;

  const history = placements.flatMap((placement, index) =>
    index === focusIndex ? [] : [placement]
  );

  return {
    completion: current?.completion ?? null,
    current,
    history,
    hours: current?.hours ?? null,
    note: completionNote,
    placements,
    studentName: facts.studentName,
  } satisfies OjtRecordsListView;
};

export const deriveOjtRecordsDetailView = (facts: OjtRecordsDetailFacts) => {
  const placement = deriveRow(facts, false);
  const hours = deriveHours(facts);

  const completion = deriveCompletion({
    completedAt: facts.completedAt,
    hours,
    officialCompletionDate: facts.officialCompletionDate,
    statusKey: ojtPlacementStatusKeyOf(facts.status),
  });

  const weeks = deriveWeeks({
    officialStartDate: facts.officialStartDate,
    timeRecords: facts.timeRecords,
    weeklyReports: facts.weeklyReports,
  });

  const dailyRecords = deriveDailyRecords(facts.timeRecords);
  const corrections = deriveCorrections(facts.timeRecords);

  const changes = deriveChanges({
    changeRequests: facts.changeRequests,
    placementSlug: facts.slug,
  });

  const carryOvers = deriveCarryOvers({
    carryOverMinutes: facts.carryOverMinutes,
    changeRequests: facts.changeRequests,
    placementSlug: facts.slug,
  });

  const priorPlacements = facts.priorPlacements.map((record) =>
    deriveRow(record, false)
  );

  const finalEvidence = deriveFinalEvidence(facts.documentSubmissions);
  const certificate = deriveCertificate(finalEvidence);
  const signedFiles = deriveSignedFiles({ finalEvidence, weeks });
  const statusKey = ojtPlacementStatusKeyOf(facts.status);
  const encodedSlug = encodeURIComponent(facts.slug);

  return {
    carryOvers,
    certificate,
    certificateReceipt: facts.certificateReceipt
      ? {
          ...facts.certificateReceipt,
          satisfied:
            facts.requiredHoursSnapshot > 0 &&
            facts.certificateReceipt.certifiedHours >=
              facts.requiredHoursSnapshot,
        }
      : null,
    changes,
    completedAt: facts.completedAt,
    completion,
    confirmedAt: facts.confirmedAt,
    corrections,
    dailyRecords,
    deployedAt: facts.deployedAt,
    endReason: facts.endReason,
    endedAt: facts.endedAt,
    exportCsvHref: `/student/records/${encodedSlug}/export`,
    exportPrintHref: `/student/records/${encodedSlug}/export?format=html`,
    finalEvidence,
    hours,
    note: completionNote,
    placement: {
      ...placement,
      completion,
      hours,
    },
    priorPlacements,
    readOnlyNote: readOnlyNoteOf(statusKey),
    schedule: facts.schedule,
    signedFiles,
    studentName: facts.studentName,
    supervisorContact: facts.supervisorContact,
    supervisorName: facts.supervisorName,
    weeks,
    workArrangement: facts.workArrangement,
    workLocation: facts.workLocation,
  } satisfies OjtRecordsDetailView;
};
