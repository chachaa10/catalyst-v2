import type { StatusTone } from "#lib/components/shared/types.ts";

export type RequirementSubmissionMode =
  | "both"
  | "digital"
  | "either"
  | "physical";

export type PlacementStatusKey =
  | "active"
  | "cancelled"
  | "completed"
  | "inactive"
  | "pending_completion_review"
  | "pending_deployment"
  | "pending_requirements"
  | "terminated";

export type RequirementStatusKey =
  | "approved"
  | "draft"
  | "missing"
  | "needs_revision"
  | "not_yet_available"
  | "rejected"
  | "submitted"
  | "superseded"
  | "under_review"
  | "waived";

export type TimeRecordStatusKey =
  | "approved"
  | "draft"
  | "needs_revision"
  | "rejected"
  | "submitted"
  | "voided";

export type WarStatusKey = "in_review" | "recorded" | "returned";

export type OvertimeStatusKey = "approved" | "denied" | "pending";

export type HoldStatusKey = "active" | "released";

export type HoldSourceKey = "company" | "school";

export type MoaProposalKindKey = "company_terms" | "revision";

export type MoaProposalStatusKey = "approved" | "rejected" | "submitted";

const monthShort = [
  "Jan",
  "Feb",
  "Mar",
  "Apr",
  "May",
  "Jun",
  "Jul",
  "Aug",
  "Sep",
  "Oct",
  "Nov",
  "Dec",
] as const;

const manilaDate = new Intl.DateTimeFormat("en-PH", {
  day: "numeric",
  month: "short",
  timeZone: "Asia/Manila",
  year: "numeric",
});

const manilaDateTime = new Intl.DateTimeFormat("en-PH", {
  day: "numeric",
  hour: "numeric",
  minute: "2-digit",
  month: "short",
  timeZone: "Asia/Manila",
  year: "numeric",
});

const dateOnlyPattern = /^\d{4}-\d{2}-\d{2}$/u;

const hasValue = (values: readonly string[], value: string) =>
  values.some((candidate) => candidate === value);

export const formatAdviserDate = (value: string | null | undefined) => {
  if (value === null || value === undefined || value.length === 0) {
    return "Not set";
  }

  if (dateOnlyPattern.test(value)) {
    const [year = 0, month = 1, day = 1] = value.split("-").map(Number);

    return manilaDate.format(new Date(Date.UTC(year, month - 1, day)));
  }

  const date = new Date(value);

  return Number.isNaN(date.getTime()) ? "Not set" : manilaDate.format(date);
};

export const formatAdviserDateTime = (value: string | null | undefined) => {
  if (value === null || value === undefined || value.length === 0) {
    return "Not set";
  }

  const date = new Date(value);

  return Number.isNaN(date.getTime()) ? "Not set" : manilaDateTime.format(date);
};

export const formatAdviserMinutes = (minutes: number | null | undefined) => {
  if (minutes === null || minutes === undefined || !Number.isFinite(minutes)) {
    return "Not recorded";
  }

  const whole = Math.max(0, Math.round(minutes));
  const hours = Math.floor(whole / 60);
  const rest = whole % 60;

  if (hours === 0) {
    return `${rest} min`;
  }

  return rest === 0 ? `${hours} h` : `${hours} h ${rest} min`;
};

export const formatAdviserBytes = (bytes: number) => {
  if (bytes < 1024) {
    return `${bytes} B`;
  }

  if (bytes < 1024 * 1024) {
    return `${(bytes / 1024).toFixed(1)} KB`;
  }

  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
};

export const addDaysToDateOnly = (value: string, days: number) => {
  if (!dateOnlyPattern.test(value)) {
    return value;
  }

  const [year = 0, month = 1, day = 1] = value.split("-").map(Number);
  const date = new Date(Date.UTC(year, month - 1, day + days));

  return `${date.getUTCFullYear()}-${String(date.getUTCMonth() + 1).padStart(2, "0")}-${String(date.getUTCDate()).padStart(2, "0")}`;
};

export const weekRangeLabel = (weekStart: string) => {
  const end = addDaysToDateOnly(weekStart, 6);
  const [, startMonth = 1, startDay = 1] = weekStart.split("-").map(Number);
  const [endYear = 0, endMonth = 1, endDay = 1] = end.split("-").map(Number);

  return `${monthShort[startMonth - 1] ?? ""} ${startDay} – ${monthShort[endMonth - 1] ?? ""} ${endDay}, ${endYear}`;
};

const placementStatusLabels: Record<PlacementStatusKey, string> = {
  active: "Active",
  cancelled: "Cancelled",
  completed: "Completed",
  inactive: "On hold",
  pending_completion_review: "Pending completion review",
  pending_deployment: "Awaiting clearance",
  pending_requirements: "Pending requirements",
  terminated: "Terminated",
};

const placementStatusOrder: readonly PlacementStatusKey[] = [
  "active",
  "cancelled",
  "completed",
  "inactive",
  "pending_completion_review",
  "pending_deployment",
  "pending_requirements",
  "terminated",
];

const isPlacementStatusKey = (value: string): value is PlacementStatusKey =>
  hasValue(placementStatusOrder, value);

interface StatusMeta<Key extends string> {
  key: Key;
  label: string;
  tone: StatusTone;
}

export const placementStatusOf = (status: string) => {
  if (!isPlacementStatusKey(status)) {
    return {
      key: "active",
      label: "Placement",
      tone: "neutral",
    } satisfies StatusMeta<PlacementStatusKey>;
  }

  let tone: StatusTone = "neutral";

  if (status === "active" || status === "completed") {
    tone = "success";
  } else if (status === "inactive") {
    tone = "warning";
  } else if (status === "pending_completion_review") {
    tone = "attention";
  }

  return {
    key: status,
    label: placementStatusLabels[status],
    tone,
  } satisfies StatusMeta<PlacementStatusKey>;
};

const requirementModeLabels: Record<RequirementSubmissionMode, string> = {
  both: "Physical and digital",
  digital: "Digital only",
  either: "Physical or digital",
  physical: "Physical only",
};

export const requirementModeLabel = (mode: RequirementSubmissionMode) =>
  requirementModeLabels[mode];

export const requirementModes = [
  { label: "Physical only", value: "physical" },
  { label: "Digital only", value: "digital" },
  { label: "Physical and digital", value: "both" },
  { label: "Physical or digital", value: "either" },
] as const satisfies readonly {
  label: string;
  value: RequirementSubmissionMode;
}[];

const requirementStatusLabels: Record<RequirementStatusKey, string> = {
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

const requirementStatusOrder: readonly RequirementStatusKey[] = [
  "approved",
  "draft",
  "missing",
  "needs_revision",
  "not_yet_available",
  "rejected",
  "submitted",
  "superseded",
  "under_review",
  "waived",
];

const isRequirementStatusKey = (value: string): value is RequirementStatusKey =>
  hasValue(requirementStatusOrder, value);

export const requirementStatusLabel = (status: string) =>
  isRequirementStatusKey(status) ? requirementStatusLabels[status] : "Updated";

export const requirementStatusTone = (status: string) => {
  if (status === "approved" || status === "waived") {
    return "success";
  }

  if (status === "needs_revision" || status === "rejected") {
    return "danger";
  }

  if (status === "submitted" || status === "under_review") {
    return "attention";
  }

  return "neutral";
};

const timeRecordStatusLabels: Record<TimeRecordStatusKey, string> = {
  approved: "Approved",
  draft: "Draft",
  needs_revision: "Needs revision",
  rejected: "Rejected",
  submitted: "Submitted for review",
  voided: "Voided",
};

const timeRecordStatusOrder: readonly TimeRecordStatusKey[] = [
  "approved",
  "draft",
  "needs_revision",
  "rejected",
  "submitted",
  "voided",
];

const isTimeRecordStatusKey = (value: string): value is TimeRecordStatusKey =>
  hasValue(timeRecordStatusOrder, value);

export const timeRecordStatusOf = (status: string) => {
  if (!isTimeRecordStatusKey(status)) {
    return {
      key: "draft",
      label: "Recorded",
      tone: "neutral",
    } satisfies StatusMeta<TimeRecordStatusKey>;
  }

  let tone: StatusTone = "neutral";

  if (status === "approved") {
    tone = "success";
  } else if (status === "submitted") {
    tone = "attention";
  } else if (status === "needs_revision" || status === "rejected") {
    tone = "danger";
  }

  return {
    key: status,
    label: timeRecordStatusLabels[status],
    tone,
  } satisfies StatusMeta<TimeRecordStatusKey>;
};

const warStatusLabels: Record<WarStatusKey, string> = {
  in_review: "Submitted for review",
  recorded: "Recorded",
  returned: "Returned for correction",
};

export const warStatusOf = (status: string) => {
  if (status === "recorded") {
    return {
      key: "recorded",
      label: warStatusLabels.recorded,
      tone: "success",
    } satisfies StatusMeta<WarStatusKey>;
  }

  if (status === "returned") {
    return {
      key: "returned",
      label: warStatusLabels.returned,
      tone: "danger",
    } satisfies StatusMeta<WarStatusKey>;
  }

  return {
    key: "in_review",
    label: warStatusLabels.in_review,
    tone: "attention",
  } satisfies StatusMeta<WarStatusKey>;
};

export const overtimeStatusOf = (status: string) => {
  if (status === "approved") {
    return {
      key: "approved",
      label: "Approved",
      tone: "success",
    } satisfies StatusMeta<OvertimeStatusKey>;
  }

  if (status === "denied") {
    return {
      key: "denied",
      label: "Denied",
      tone: "danger",
    } satisfies StatusMeta<OvertimeStatusKey>;
  }

  return {
    key: "pending",
    label: "Pending adviser review",
    tone: "attention",
  } satisfies StatusMeta<OvertimeStatusKey>;
};

export const holdSourceLabel = (source: HoldSourceKey) =>
  source === "company" ? "Company restriction" : "School restriction";

export const holdStatusLabel = (status: HoldStatusKey) =>
  status === "active" ? "Active" : "Released";

export const moaProposalKindLabel = (kind: MoaProposalKindKey) =>
  kind === "company_terms" ? "Company-authored terms" : "Proposed revision";

export const moaProposalStatusOf = (status: string) => {
  if (status === "approved") {
    return {
      key: "approved",
      label: "Approved",
      tone: "success",
    } satisfies StatusMeta<MoaProposalStatusKey>;
  }

  if (status === "rejected") {
    return {
      key: "rejected",
      label: "Rejected",
      tone: "danger",
    } satisfies StatusMeta<MoaProposalStatusKey>;
  }

  return {
    key: "submitted",
    label: "Waiting for review",
    tone: "attention",
  } satisfies StatusMeta<MoaProposalStatusKey>;
};

export const templateVariantLabel = (variant: string | null) => {
  if (variant === "general") {
    return "General";
  }

  if (variant === "named") {
    return "Named";
  }

  return null;
};

export const templateDisplayLabel = (label: string, variant: string | null) => {
  const suffix = templateVariantLabel(variant);

  if (suffix === null) {
    return label;
  }

  return label.toLowerCase().includes(suffix.toLowerCase())
    ? label
    : `${label} (${suffix})`;
};

export interface AdviserCreditSummaryView {
  excessMinutes: number;
  progressPercent: number | null;
  actualMinutes: number;
  authorizedOvertimeMinutes: number;
  creditWithheldMinutes: number;
  officialMinutes: number;
  pendingOvertimeMinutes: number;
  remainingMinutes: number | null;
  verifiedMinutes: number;
}

export interface AdviserPlacementHeaderView {
  companyName: string;
  officialStartDate: string | null;
  positionTitle: string;
  programName: string;
  statusLabel: string;
  studentName: string;
}

export interface AdviserPlacementSummaryView {
  blockedReason: string | null;
  canRecord: boolean;
  credit: AdviserCreditSummaryView;
  placement: AdviserPlacementHeaderView;
}

export interface AdviserPlacementListRow {
  pendingCompletion: boolean;
  companyName: string;
  officialMinutes: number;
  officialStartDate: string | null;
  pendingOvertimeMinutes: number;
  remainingMinutes: number | null;
  slug: string;
  statusLabel: string;
  studentName: string;
  targetMinutes: number | null;
}

export interface AdviserSharedCoverageRow {
  slug: string;
  agreementReference: string;
  companyName: string;
  coveredFrom: string;
  coveredUntil: string | null;
  coveredWorkplace: string | null;
  notarized: boolean;
  notes: string | null;
  statusLabel: string;
  verifiedByName: string | null;
}

export interface AdviserMoaCoverageView {
  agreementReference: string | null;
  coveredFrom: string;
  coveredUntil: string | null;
  coveredWorkplace: string | null;
  key: string;
  notarized: boolean;
  notes: string | null;
  statusLabel: string;
}

export interface AdviserHoldView {
  endsOn: string | null;
  isActive: boolean;
  key: string;
  reason: string;
  releaseReason: string | null;
  sourceKey: HoldSourceKey;
  sourceLabel: string;
  startsOn: string;
  statusLabel: string;
}

export interface AdviserOvertimeView {
  conditions: string | null;
  coveredFrom: string;
  coveredUntil: string | null;
  decidedAt: string | null;
  decidedByName: string | null;
  decisionReason: string | null;
  documentFileName: string | null;
  key: string;
  maxMinutes: number | null;
  statusKey: OvertimeStatusKey;
  statusLabel: string;
  submittedAt: string;
}

export interface AdviserRequirementView {
  canRecordReceipt: boolean;
  canReview: boolean;
  late: boolean;
  name: string;
  slug: string;
  statusLabel: string;
  statusTone: StatusTone;
  submissionMode: RequirementSubmissionMode;
  submissionModeLabel: string;
}

export interface AdviserTimeRecordView {
  breakMinutes: number;
  canReview: boolean;
  excessMinutes: number;
  key: string;
  renderedMinutes: number;
  reviewReason: string | null;
  reviewedAt: string | null;
  statusLabel: string;
  timeIn: string;
  timeOut: string;
  workDate: string;
}

export interface AdviserMoaProposalView {
  agreementReference: string | null;
  createdAt: string;
  hasDocument: boolean;
  key: string;
  kindKey: MoaProposalKindKey;
  kindLabel: string;
  reviewReason: string | null;
  reviewedAt: string | null;
  reviewedByName: string | null;
  statusKey: MoaProposalStatusKey;
  statusLabel: string;
  terms: string;
}

export interface AdviserWarRow {
  canReopen: boolean;
  id: string;
  placementSlug: string;
  revision: number;
  statusLabel: string;
  studentName: string;
  submittedAt: string;
  weekStart: string;
}

export interface AdviserTemplateRow {
  downloadHref: string;
  fileName: string;
  instructions: string;
  kind: string;
  label: string;
  publishedAt: string;
  sizeBytes: number;
  variant: string | null;
  version: number;
}

export interface RepresentativePlacementRow {
  adviserName: string | null;
  branchName: string | null;
  officialMinutes: number;
  officialStartDate: string | null;
  positionTitle: string;
  programName: string;
  remainingMinutes: number | null;
  semesterEndDate: string | null;
  slug: string;
  statusLabel: string;
  studentName: string;
  targetMinutes: number | null;
}
