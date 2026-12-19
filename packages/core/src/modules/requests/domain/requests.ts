import { Data } from "effect";

export const requestKinds = [
  "placement_change",
  "account_correction",
  "privacy",
  "concern",
] as const;

export type RequestKind = (typeof requestKinds)[number];

export const requestStatusFilters = ["all", "open", "closed"] as const;

export type RequestStatusGroup = "open" | "closed";

export type RequestStatusFilter = "all" | RequestStatusGroup;

export const placementChangeTypes = [
  "cancellation",
  "termination",
  "transfer",
  "detail_correction",
] as const;

export type PlacementChangeType = (typeof placementChangeTypes)[number];

export const placementReasonCategories = [
  "schedule_conflict",
  "health_or_safety",
  "task_mismatch",
  "commute_or_relocation",
  "personal_or_family",
  "other",
] as const;

export type PlacementReasonCategory =
  (typeof placementReasonCategories)[number];

export const replacementReadinessValues = [
  "not_started",
  "searching",
  "identified",
  "in_progress",
] as const;

export type ReplacementReadiness = (typeof replacementReadinessValues)[number];

export const placementReasonMinLength = 15;
export const placementReasonMaxLength = 1000;
export const concernSubjectMinLength = 5;
export const concernSubjectMaxLength = 200;
export const concernDetailsMinLength = 20;
export const concernDetailsMaxLength = 4000;

export const correctionFieldOrder = [
  "studentId",
  "givenName",
  "middleName",
  "surname",
  "extensionName",
  "birthday",
  "gender",
  "email",
] as const;

export const correctionFieldLabels: Record<string, string> = {
  birthday: "Birthday",
  email: "Email address",
  extensionName: "Extension name",
  gender: "Gender",
  givenName: "Given name",
  middleName: "Middle name",
  studentId: "Student ID",
  surname: "Surname",
};

export const requestKindLabels: Record<RequestKind, string> = {
  account_correction: "Account correction",
  concern: "Confidential concern",
  placement_change: "Placement change",
  privacy: "Privacy request",
};

export const placementChangeTypeLabels: Record<PlacementChangeType, string> = {
  cancellation: "Cancellation",
  detail_correction: "Detail correction",
  termination: "Termination",
  transfer: "Transfer",
};

export const placementReasonCategoryLabels: Record<
  PlacementReasonCategory,
  string
> = {
  commute_or_relocation: "Commute or relocation",
  health_or_safety: "Health or safety",
  other: "Other reason",
  personal_or_family: "Personal or family reason",
  schedule_conflict: "Schedule conflict",
  task_mismatch: "Tasks do not match the placement",
};

export const replacementReadinessLabels: Record<ReplacementReadiness, string> =
  {
    identified: "Host company identified",
    in_progress: "Acceptance or agreement in progress",
    not_started: "Not started yet",
    searching: "Searching for a host company",
  };

const placementStatusLabels: Record<string, string> = {
  approved: "Approved",
  cancelled: "Cancelled",
  pending: "Pending review",
  rejected: "Rejected",
  under_review: "Under review",
};

const correctionStatusLabels: Record<string, string> = {
  approved: "Approved",
  cancelled: "Cancelled",
  pending: "Pending review",
  rejected: "Rejected",
  superseded: "Superseded",
  under_review: "Under review",
};

const privacyStatusLabels: Record<string, string> = {
  approved: "Approved",
  fulfilled: "Fulfilled",
  pending: "Pending",
  rejected: "Rejected",
  under_review: "Under review",
};

const complaintStatusLabels: Record<string, string> = {
  dismissed: "Dismissed",
  resolved: "Resolved",
  submitted: "Submitted",
  under_investigation: "Under investigation",
};

export const privacyRequestTypeLabels: Record<string, string> = {
  access: "Access",
  consent_withdrawal: "Consent withdrawal",
  correction: "Correction",
  erasure_blocking: "Erasure or blocking",
  objection: "Objection",
  portability: "Portability",
};

export const placementChangeTypeLabelOf = (value: string) => {
  const label = placementChangeTypeLabels[value as PlacementChangeType];

  return label ?? "Placement change";
};

export const placementReasonCategoryLabelOf = (value: string | null) => {
  if (value === null) {
    return "Not set";
  }

  const label = placementReasonCategoryLabels[value as PlacementReasonCategory];

  return label ?? value;
};

export const replacementReadinessLabelOf = (value: string | null) => {
  if (value === null) {
    return "Not set";
  }

  const label = replacementReadinessLabels[value as ReplacementReadiness];

  return label ?? value;
};

export const privacyRequestTypeLabelOf = (value: string) =>
  privacyRequestTypeLabels[value] ?? "Privacy request";

export const correctionFieldLabelOf = (value: string) =>
  correctionFieldLabels[value] ?? value;

export const isPlacementChangeType = (
  value: string
): value is PlacementChangeType =>
  placementChangeTypes.some((candidate) => candidate === value);

export const isPlacementReasonCategory = (
  value: string
): value is PlacementReasonCategory =>
  placementReasonCategories.some((candidate) => candidate === value);

export const isReplacementReadiness = (
  value: string
): value is ReplacementReadiness =>
  replacementReadinessValues.some((candidate) => candidate === value);

export const requestStatusLabelOf = (kind: RequestKind, status: string) => {
  if (kind === "placement_change") {
    return placementStatusLabels[status] ?? status;
  }

  if (kind === "account_correction") {
    return correctionStatusLabels[status] ?? status;
  }

  if (kind === "privacy") {
    return privacyStatusLabels[status] ?? status;
  }

  return complaintStatusLabels[status] ?? status;
};

export const requestStatusGroupOf = (
  kind: RequestKind,
  status: string
): RequestStatusGroup => {
  if (kind === "concern") {
    return status === "submitted" || status === "under_investigation"
      ? "open"
      : "closed";
  }

  return status === "pending" || status === "under_review" ? "open" : "closed";
};

export const canWithdrawRequest = (kind: RequestKind, status: string) =>
  (kind === "placement_change" || kind === "account_correction") &&
  (status === "pending" || status === "under_review");

export const requestKindFilterOf = (
  value: string | null | undefined
): RequestKind | "all" =>
  value === "placement_change" ||
  value === "account_correction" ||
  value === "privacy" ||
  value === "concern"
    ? value
    : "all";

export const requestStatusFilterOf = (
  value: string | null | undefined
): RequestStatusFilter =>
  value === "open" || value === "closed" ? value : "all";

export const placementEligibleTypesForStatus = (
  status: string
): readonly PlacementChangeType[] => {
  if (status === "pending_requirements" || status === "pending_deployment") {
    return ["cancellation", "transfer", "detail_correction"];
  }

  if (status === "active") {
    return ["termination", "transfer", "detail_correction"];
  }

  if (status === "inactive") {
    return ["transfer", "detail_correction"];
  }

  return [];
};

export const placementEligibilityNoteForStatus = (status: string) => {
  if (status === "pending_requirements" || status === "pending_deployment") {
    return "Your placement is not deployed yet. Cancellation, transfer and detail correction are available. Termination opens after deployment.";
  }

  if (status === "active") {
    return "Your placement is active. Termination, transfer and detail correction are available. Cancellation applies only before deployment.";
  }

  if (status === "inactive") {
    return "Your placement is paused. Transfer and detail correction are available. Contact your adviser about resuming or ending the placement.";
  }

  return "Placement changes are not available after your placement ends. Contact your adviser or the OJT office about records or a new placement.";
};

export interface RequestThreadLink {
  readonly slug: string;
  readonly status: string;
}

export interface RequestListRow {
  readonly contextLabel: string;
  readonly createdAt: string;
  readonly detailHref: string;
  readonly id: string;
  readonly isOpen: boolean;
  readonly kind: RequestKind;
  readonly office: string;
  readonly reference: string;
  readonly status: string;
  readonly statusGroup: RequestStatusGroup;
  readonly statusLabel: string;
  readonly thread: RequestThreadLink | null;
  readonly title: string;
  readonly typeLabel: string;
}

export interface RequestListCounts {
  readonly all: number;
  readonly closed: number;
  readonly open: number;
}

export interface RequestListRead {
  readonly counts: RequestListCounts;
  readonly items: readonly RequestListRow[];
  readonly kindFilter: RequestKind | "all";
  readonly statusFilter: RequestStatusFilter;
  readonly total: number;
}

export interface PlacementProposedChanges {
  readonly category: string | null;
  readonly effectiveDate: string | null;
  readonly replacementReadiness: string | null;
}

export interface PlacementPreviousSnapshot {
  readonly companyName: string | null;
  readonly officialCompletionDate: string | null;
  readonly officialStartDate: string | null;
  readonly positionTitle: string | null;
  readonly schedule: string | null;
  readonly status: string | null;
}

export interface PlacementRequestDetail {
  readonly canWithdraw: boolean;
  readonly createdAt: string;
  readonly decidedAt: string | null;
  readonly kind: "placement_change";
  readonly office: string;
  readonly placement: {
    readonly adviserName: string | null;
    readonly approvedMinutes: number;
    readonly companyName: string;
    readonly officialCompletionDate: string | null;
    readonly officialStartDate: string | null;
    readonly positionTitle: string;
    readonly requiredMinutes: number;
    readonly schedule: string | null;
    readonly status: string;
  };
  readonly previous: PlacementPreviousSnapshot | null;
  readonly proposed: PlacementProposedChanges;
  readonly reason: string;
  readonly requestType: PlacementChangeType;
  readonly reviewReason: string | null;
  readonly slug: string;
  readonly status: string;
  readonly statusGroup: RequestStatusGroup;
  readonly statusLabel: string;
  readonly thread: RequestThreadLink | null;
  readonly typeLabel: string;
}

export interface AccountCorrectionChange {
  readonly field: string;
  readonly label: string;
  readonly previous: string | null;
  readonly proposed: string | null;
}

export interface AccountCorrectionDetail {
  readonly canWithdraw: boolean;
  readonly changes: readonly AccountCorrectionChange[];
  readonly createdAt: string;
  readonly decidedAt: string | null;
  readonly evidence: {
    readonly fileName: string;
    readonly href: string;
    readonly mimeType: string;
    readonly sizeBytes: number;
  } | null;
  readonly kind: "account_correction";
  readonly office: string;
  readonly reason: string;
  readonly reviewReason: string | null;
  readonly slug: string;
  readonly status: string;
  readonly statusGroup: RequestStatusGroup;
  readonly statusLabel: string;
  readonly thread: RequestThreadLink | null;
  readonly typeLabel: string;
}

export type RequestDetail = PlacementRequestDetail | AccountCorrectionDetail;

export type RequestDetailResolution =
  | { readonly kind: "detail"; readonly value: RequestDetail }
  | { readonly kind: "privacy"; readonly slug: string }
  | { readonly kind: "concern"; readonly slug: string };

export interface ConcernUrgentContact {
  readonly contact: string;
  readonly label: string;
}

export interface ConcernDetail {
  readonly companyName: string;
  readonly createdAt: string;
  readonly details: string;
  readonly kind: "concern";
  readonly office: string;
  readonly placementTitle: string | null;
  readonly resolutionReason: string | null;
  readonly resolvedAt: string | null;
  readonly slug: string;
  readonly status: string;
  readonly statusGroup: RequestStatusGroup;
  readonly statusLabel: string;
  readonly subject: string;
  readonly thread: RequestThreadLink | null;
  readonly urgentContacts: readonly ConcernUrgentContact[];
}

export interface RequestCompanyOption {
  readonly id: string;
  readonly name: string;
}

export interface PlacementRequestContext {
  readonly adviserName: string | null;
  readonly approvedMinutes: number;
  readonly companyName: string;
  readonly eligibleTypes: readonly PlacementChangeType[];
  readonly note: string;
  readonly officialStartDate: string | null;
  readonly positionTitle: string;
  readonly requiredMinutes: number;
  readonly status: string;
}

export interface CorrectionPrefill {
  readonly birthday: string;
  readonly email: string;
  readonly extensionName: string;
  readonly gender: string;
  readonly givenName: string;
  readonly middleName: string;
  readonly studentId: string;
  readonly surname: string;
}

export interface NewRequestOptions {
  readonly concernBlockedReason: string | null;
  readonly concernCompanies: readonly RequestCompanyOption[];
  readonly correction: CorrectionPrefill | null;
  readonly placement: PlacementRequestContext | null;
  readonly urgentContacts: readonly ConcernUrgentContact[];
}

export interface PlacementRequestDraftInput {
  readonly acknowledgment: boolean;
  readonly category: string;
  readonly effectiveDate: string;
  readonly reason: string;
  readonly replacementReadiness: string;
  readonly requestType: string;
}

export interface PlacementRequestNormalized {
  readonly category: PlacementReasonCategory;
  readonly effectiveDate: string | null;
  readonly reason: string;
  readonly replacementReadiness: ReplacementReadiness | null;
  readonly requestType: PlacementChangeType;
}

export interface ConcernDraftInput {
  readonly acknowledgment: boolean;
  readonly companyId: string;
  readonly details: string;
  readonly subject: string;
}

export interface ConcernNormalized {
  readonly companyId: string;
  readonly details: string;
  readonly subject: string;
}

export interface DraftValidation<Value> {
  readonly fieldErrors: Record<string, string>;
  readonly value: Value | null;
}

export class RequestValidationError extends Data.TaggedError(
  "RequestValidationError"
)<{
  readonly code: "VALIDATION";
  readonly fieldErrors: Record<string, string>;
  readonly message: string;
}> {}

const dateOnlyPattern = /^\d{4}-\d{2}-\d{2}$/u;

export const isValidDateOnly = (value: string) => {
  if (!dateOnlyPattern.test(value)) {
    return false;
  }

  const [year = 0, month = 1, day = 1] = value.split("-").map(Number);
  const date = new Date(Date.UTC(year, month - 1, day));

  return (
    date.getUTCFullYear() === year &&
    date.getUTCMonth() === month - 1 &&
    date.getUTCDate() === day
  );
};

const manilaDateFormat = new Intl.DateTimeFormat("en-US", {
  day: "2-digit",
  month: "2-digit",
  timeZone: "Asia/Manila",
  year: "numeric",
});

export const manilaDateOnly = (now: Date) => {
  const record: Record<string, string> = {};

  for (const part of manilaDateFormat.formatToParts(now)) {
    record[part.type] = part.value;
  }

  return `${record["year"] ?? "1970"}-${record["month"] ?? "01"}-${record["day"] ?? "01"}`;
};

export const validatePlacementRequestDraft = (
  draft: PlacementRequestDraftInput,
  context: { readonly status: string; readonly today: string }
): DraftValidation<PlacementRequestNormalized> => {
  const fieldErrors: Record<string, string> = {};
  const requestTypeRaw = draft.requestType.trim();
  const eligible = placementEligibleTypesForStatus(context.status);
  let requestType: PlacementChangeType | null = null;

  if (!isPlacementChangeType(requestTypeRaw)) {
    fieldErrors["requestType"] = "Choose a placement request type.";
  } else if (eligible.some((candidate) => candidate === requestTypeRaw)) {
    requestType = requestTypeRaw;
  } else {
    if (requestTypeRaw === "cancellation" && context.status === "active") {
      fieldErrors["requestType"] =
        "Cancellation is not available after deployment. Use termination or transfer.";
    } else if (
      requestTypeRaw === "termination" &&
      (context.status === "pending_requirements" ||
        context.status === "pending_deployment")
    ) {
      fieldErrors["requestType"] =
        "Termination is not available before deployment. Use cancellation or transfer.";
    } else {
      fieldErrors["requestType"] =
        "That placement request type is not available for your placement now.";
    }
  }

  const categoryRaw = draft.category.trim();
  let category: PlacementReasonCategory | null = null;

  if (categoryRaw.length === 0) {
    fieldErrors["category"] =
      "Choose the reason category that fits this request.";
  } else if (isPlacementReasonCategory(categoryRaw)) {
    category = categoryRaw;
  } else {
    fieldErrors["category"] = "Choose a valid reason category.";
  }

  const reason = draft.reason.trim();

  if (reason.length < placementReasonMinLength) {
    fieldErrors["reason"] =
      `Give at least ${placementReasonMinLength} characters to explain the request.`;
  } else if (reason.length > placementReasonMaxLength) {
    fieldErrors["reason"] =
      `Keep the explanation to ${placementReasonMaxLength} characters or fewer.`;
  }

  const effectiveDateRaw = draft.effectiveDate.trim();
  let effectiveDate: string | null = null;

  if (effectiveDateRaw.length > 0) {
    if (!isValidDateOnly(effectiveDateRaw)) {
      fieldErrors["effectiveDate"] = "Enter a valid date in YYYY-MM-DD format.";
    } else if (effectiveDateRaw < context.today) {
      fieldErrors["effectiveDate"] = "Choose today or a later date.";
    } else {
      effectiveDate = effectiveDateRaw;
    }
  }

  const readinessRaw = draft.replacementReadiness.trim();
  let replacementReadiness: ReplacementReadiness | null = null;

  if (requestType === "transfer") {
    if (readinessRaw.length === 0) {
      fieldErrors["replacementReadiness"] =
        "Choose your replacement readiness.";
    } else if (isReplacementReadiness(readinessRaw)) {
      replacementReadiness = readinessRaw;
    } else {
      fieldErrors["replacementReadiness"] =
        "Choose a valid replacement readiness.";
    }
  }

  if (!draft.acknowledgment) {
    fieldErrors["acknowledgment"] =
      "Confirm that you understand the request does not change your placement until your adviser records a decision.";
  }

  if (
    Object.keys(fieldErrors).length > 0 ||
    requestType === null ||
    category === null
  ) {
    return { fieldErrors, value: null };
  }

  return {
    fieldErrors,
    value: {
      category,
      effectiveDate,
      reason,
      replacementReadiness,
      requestType,
    },
  };
};

export const validateConcernDraft = (
  draft: ConcernDraftInput,
  allowedCompanyIds: readonly string[]
): DraftValidation<ConcernNormalized> => {
  const fieldErrors: Record<string, string> = {};
  const companyId = draft.companyId.trim();

  if (companyId.length === 0) {
    fieldErrors["companyId"] = "Choose your placement company.";
  } else if (!allowedCompanyIds.some((id) => id === companyId)) {
    fieldErrors["companyId"] = "Choose a company from your placement records.";
  }

  const subject = draft.subject.trim();

  if (subject.length < concernSubjectMinLength) {
    fieldErrors["subject"] =
      `Enter a concern subject of at least ${concernSubjectMinLength} characters.`;
  } else if (subject.length > concernSubjectMaxLength) {
    fieldErrors["subject"] =
      `Keep the subject to ${concernSubjectMaxLength} characters or fewer.`;
  }

  const details = draft.details.trim();

  if (details.length < concernDetailsMinLength) {
    fieldErrors["details"] =
      `Describe the concern in at least ${concernDetailsMinLength} characters.`;
  } else if (details.length > concernDetailsMaxLength) {
    fieldErrors["details"] =
      `Keep the details to ${concernDetailsMaxLength} characters or fewer.`;
  }

  if (!draft.acknowledgment) {
    fieldErrors["acknowledgment"] =
      "Confirm that you understand who can see this concern.";
  }

  if (Object.keys(fieldErrors).length > 0) {
    return { fieldErrors, value: null };
  }

  return {
    fieldErrors,
    value: { companyId, details, subject },
  };
};

export const unknownRecordOf = (
  value: unknown
): Record<string, unknown> | null => {
  if (typeof value !== "object" || value === null || Array.isArray(value)) {
    return null;
  }

  return value as Record<string, unknown>;
};

export const stringRecordOf = (
  value: unknown
): Record<string, string> | null => {
  const record = unknownRecordOf(value);

  if (record === null) {
    return null;
  }

  const entries: [string, string][] = [];

  for (const [key, raw] of Object.entries(record)) {
    if (typeof raw === "string") {
      entries.push([key, raw]);
    }
  }

  return entries.length === 0 ? null : Object.fromEntries(entries);
};

export const placementProposedChangesOf = (
  value: unknown
): PlacementProposedChanges => {
  const record = unknownRecordOf(value);
  const category = record?.["category"];
  const effectiveDate = record?.["effectiveDate"];
  const readiness = record?.["replacementReadiness"];

  return {
    category:
      typeof category === "string" && category.length > 0 ? category : null,
    effectiveDate:
      typeof effectiveDate === "string" && effectiveDate.length > 0
        ? effectiveDate
        : null,
    replacementReadiness:
      typeof readiness === "string" && readiness.length > 0 ? readiness : null,
  };
};

export const placementPreviousSnapshotOf = (
  value: unknown
): PlacementPreviousSnapshot | null => {
  const record = unknownRecordOf(value);

  if (record === null) {
    return null;
  }

  const read = (key: string) => {
    const raw = record[key];

    return typeof raw === "string" && raw.length > 0 ? raw : null;
  };

  return {
    companyName: read("companyName"),
    officialCompletionDate: read("officialCompletionDate"),
    officialStartDate: read("officialStartDate"),
    positionTitle: read("positionTitle"),
    schedule: read("schedule"),
    status: read("status"),
  };
};

export const correctionChangesOf = (
  previous: Record<string, string> | null,
  proposed: Record<string, string>
): AccountCorrectionChange[] => {
  const changes: AccountCorrectionChange[] = [];
  const seen = new Set<string>();

  for (const field of correctionFieldOrder) {
    const value = proposed[field];

    if (value === undefined) {
      continue;
    }

    seen.add(field);
    changes.push({
      field,
      label: correctionFieldLabelOf(field),
      previous: previous?.[field] ?? null,
      proposed: value,
    });
  }

  for (const [field, value] of Object.entries(proposed)) {
    if (seen.has(field)) {
      continue;
    }

    changes.push({
      field,
      label: correctionFieldLabelOf(field),
      previous: previous?.[field] ?? null,
      proposed: value,
    });
  }

  return changes;
};

export const previewText = (value: string, limit = 90) => {
  const compact = value.replaceAll(/\s+/gu, " ").trim();

  if (compact.length <= limit) {
    return compact;
  }

  return `${compact.slice(0, limit - 1)}…`;
};

export const concernContactsFromSetting = (
  value: unknown
): ConcernUrgentContact[] => {
  const record = unknownRecordOf(value);
  const items = Array.isArray(value) ? value : record === null ? [] : [value];
  const contacts: ConcernUrgentContact[] = [];

  for (const item of items) {
    const fields = unknownRecordOf(item);

    if (fields === null) {
      continue;
    }

    const labelRaw = fields["label"];
    const contactRaw = fields["contact"] ?? fields["value"];
    const label = typeof labelRaw === "string" ? labelRaw.trim() : "";
    const contact = typeof contactRaw === "string" ? contactRaw.trim() : "";

    if (label.length === 0 || contact.length === 0) {
      continue;
    }

    contacts.push({
      contact: contact.slice(0, 200),
      label: label.slice(0, 120),
    });
  }

  return contacts;
};
