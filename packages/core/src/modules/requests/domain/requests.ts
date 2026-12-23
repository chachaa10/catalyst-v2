import { Data, Predicate } from "effect";
import type { Schema } from "effect";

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

export type RequestFieldErrorReason =
  | "acknowledgment_required"
  | "choose_company_from_records"
  | "choose_placement_company"
  | "choose_placement_request_type"
  | "choose_reason_category"
  | "choose_replacement_readiness"
  | "choose_valid_reason_category"
  | "choose_valid_replacement_readiness"
  | "cancellation_after_deployment"
  | "concern_acknowledgment_required"
  | "details_too_long"
  | "details_too_short"
  | "effective_date_past"
  | "invalid_effective_date"
  | "keep_explanation_too_long"
  | "placement_request_type_unavailable"
  | "reason_too_long"
  | "reason_too_short"
  | "subject_too_long"
  | "subject_too_short"
  | "termination_before_deployment";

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
  "employeeId",
  "givenName",
  "middleName",
  "surname",
  "extensionName",
  "birthday",
  "gender",
  "email",
] as const;

export const correctionFieldLabels = {
  birthday: "Birthday",
  email: "Email address",
  employeeId: "Employee ID",
  extensionName: "Extension name",
  gender: "Gender",
  givenName: "Given name",
  middleName: "Middle name",
  studentId: "Student ID",
  surname: "Surname",
};

const correctionFieldLabelByKey = new Map(
  Object.entries(correctionFieldLabels)
);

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

const placementStatusLabels = {
  approved: "Approved",
  cancelled: "Cancelled",
  pending: "Pending review",
  rejected: "Rejected",
  under_review: "Under review",
};

const correctionStatusLabels = {
  approved: "Approved",
  cancelled: "Cancelled",
  pending: "Pending review",
  rejected: "Rejected",
  superseded: "Superseded",
  under_review: "Under review",
};

const privacyStatusLabels = {
  approved: "Approved",
  fulfilled: "Fulfilled",
  pending: "Pending",
  rejected: "Rejected",
  under_review: "Under review",
};

const complaintStatusLabels = {
  dismissed: "Dismissed",
  resolved: "Resolved",
  submitted: "Submitted",
  under_investigation: "Under investigation",
};

const placementStatusLabelByKey = new Map(
  Object.entries(placementStatusLabels)
);

const correctionStatusLabelByKey = new Map(
  Object.entries(correctionStatusLabels)
);

const privacyStatusLabelByKey = new Map(Object.entries(privacyStatusLabels));

const complaintStatusLabelByKey = new Map(
  Object.entries(complaintStatusLabels)
);

export const privacyRequestTypeLabels = {
  access: "Access",
  consent_withdrawal: "Consent withdrawal",
  correction: "Correction",
  erasure_blocking: "Erasure or blocking",
  objection: "Objection",
  portability: "Portability",
};

const privacyRequestTypeLabelByKey = new Map(
  Object.entries(privacyRequestTypeLabels)
);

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

export const placementChangeTypeLabelOf = (value: string) =>
  isPlacementChangeType(value)
    ? placementChangeTypeLabels[value]
    : "Placement change";

export const placementReasonCategoryLabelOf = (value: string | null) => {
  if (value === null) {
    return "Not set";
  }

  return isPlacementReasonCategory(value)
    ? placementReasonCategoryLabels[value]
    : value;
};

export const replacementReadinessLabelOf = (value: string | null) => {
  if (value === null) {
    return "Not set";
  }

  return isReplacementReadiness(value)
    ? replacementReadinessLabels[value]
    : value;
};

export const privacyRequestTypeLabelOf = (value: string) =>
  privacyRequestTypeLabelByKey.get(value) ?? "Privacy request";

export const correctionFieldLabelOf = (value: string) =>
  correctionFieldLabelByKey.get(value) ?? value;

export const requestStatusLabelOf = (kind: RequestKind, status: string) => {
  if (kind === "placement_change") {
    return placementStatusLabelByKey.get(status) ?? status;
  }

  if (kind === "account_correction") {
    return correctionStatusLabelByKey.get(status) ?? status;
  }

  if (kind === "privacy") {
    return privacyStatusLabelByKey.get(status) ?? status;
  }

  return complaintStatusLabelByKey.get(status) ?? status;
};

export const requestStatusGroupOf = (kind: RequestKind, status: string) => {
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

export const requestKindFilterOf = (value: string | null | undefined) =>
  requestKinds.find((kind) => kind === value) ?? "all";

export const requestStatusFilterOf = (value: string | null | undefined) =>
  requestStatusFilters.find((status) => status === value) ?? "all";

export const placementEligibleTypesForStatus = (status: string) => {
  if (status === "pending_requirements" || status === "pending_deployment") {
    return [
      "cancellation",
      "transfer",
      "detail_correction",
    ] satisfies readonly PlacementChangeType[];
  }

  if (status === "active") {
    return [
      "termination",
      "transfer",
      "detail_correction",
    ] satisfies readonly PlacementChangeType[];
  }

  if (status === "inactive") {
    return [
      "transfer",
      "detail_correction",
    ] satisfies readonly PlacementChangeType[];
  }

  return [] satisfies readonly PlacementChangeType[];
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

export const accountCorrectionRoles = [
  "student",
  "adviser",
  "auditor",
  "company_representative",
] as const;

export type AccountCorrectionRole = (typeof accountCorrectionRoles)[number];

export const isAccountCorrectionRole = (
  value: string
): value is AccountCorrectionRole =>
  accountCorrectionRoles.some((role) => role === value);

export interface CorrectionPrefill {
  readonly birthday: string;
  readonly email: string;
  readonly employeeId: string;
  readonly extensionName: string;
  readonly gender: string;
  readonly givenName: string;
  readonly middleName: string;
  readonly studentId: string;
  readonly surname: string;
}

export interface AccountCorrectionDraftValues {
  readonly birthday?: string | undefined;
  readonly email?: string | undefined;
  readonly employeeId?: string | undefined;
  readonly extensionName?: string | undefined;
  readonly gender?: string | undefined;
  readonly givenName?: string | undefined;
  readonly middleName?: string | undefined;
  readonly reason?: string | undefined;
  readonly studentId?: string | undefined;
  readonly surname?: string | undefined;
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
  readonly fieldErrors: Record<string, RequestFieldErrorReason>;
  readonly value: Value | null;
}

export class RequestValidationError extends Data.TaggedError(
  "RequestValidationError"
)<{
  readonly fieldErrors: Record<string, string>;
  readonly transient: false;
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

const placementRequestTypeState = (raw: string, status: string) => {
  const eligible = placementEligibleTypesForStatus(status);
  let error: RequestFieldErrorReason | null = null;
  let value: PlacementChangeType | null = null;

  if (!isPlacementChangeType(raw)) {
    error = "choose_placement_request_type";
  } else if (eligible.some((candidate) => candidate === raw)) {
    value = raw;
  } else if (raw === "cancellation" && status === "active") {
    error = "cancellation_after_deployment";
  } else if (
    raw === "termination" &&
    (status === "pending_requirements" || status === "pending_deployment")
  ) {
    error = "termination_before_deployment";
  } else {
    error = "placement_request_type_unavailable";
  }

  return { error, value };
};

const placementCategoryState = (raw: string) => {
  let error: RequestFieldErrorReason | null = null;
  let value: PlacementReasonCategory | null = null;

  if (raw.length === 0) {
    error = "choose_reason_category";
  } else if (isPlacementReasonCategory(raw)) {
    value = raw;
  } else {
    error = "choose_valid_reason_category";
  }

  return { error, value };
};

const placementReasonErrorOf = (reason: string) => {
  let error: RequestFieldErrorReason | null = null;

  if (reason.length < placementReasonMinLength) {
    error = "reason_too_short";
  } else if (reason.length > placementReasonMaxLength) {
    error = "keep_explanation_too_long";
  }

  return error;
};

const placementEffectiveDateState = (raw: string, today: string) => {
  let error: RequestFieldErrorReason | null = null;
  let value: string | null = null;

  if (raw.length > 0) {
    if (!isValidDateOnly(raw)) {
      error = "invalid_effective_date";
    } else if (raw < today) {
      error = "effective_date_past";
    } else {
      value = raw;
    }
  }

  return { error, value };
};

const placementReadinessState = (
  raw: string,
  requestType: PlacementChangeType | null
) => {
  let error: RequestFieldErrorReason | null = null;
  let value: ReplacementReadiness | null = null;

  if (requestType === "transfer") {
    if (raw.length === 0) {
      error = "choose_replacement_readiness";
    } else if (isReplacementReadiness(raw)) {
      value = raw;
    } else {
      error = "choose_valid_replacement_readiness";
    }
  }

  return { error, value };
};

export const validatePlacementRequestDraft = (
  draft: PlacementRequestDraftInput,
  context: { readonly status: string; readonly today: string }
) => {
  const fieldErrors: Record<string, RequestFieldErrorReason> = {};

  const requestTypeState = placementRequestTypeState(
    draft.requestType.trim(),
    context.status
  );

  if (requestTypeState.error !== null) {
    fieldErrors["requestType"] = requestTypeState.error;
  }

  const requestType = requestTypeState.value;
  const categoryState = placementCategoryState(draft.category.trim());

  if (categoryState.error !== null) {
    fieldErrors["category"] = categoryState.error;
  }

  const category = categoryState.value;
  const reason = draft.reason.trim();
  const reasonError = placementReasonErrorOf(reason);

  if (reasonError !== null) {
    fieldErrors["reason"] = reasonError;
  }

  const effectiveDateState = placementEffectiveDateState(
    draft.effectiveDate.trim(),
    context.today
  );

  if (effectiveDateState.error !== null) {
    fieldErrors["effectiveDate"] = effectiveDateState.error;
  }

  const effectiveDate = effectiveDateState.value;

  const readinessState = placementReadinessState(
    draft.replacementReadiness.trim(),
    requestType
  );

  if (readinessState.error !== null) {
    fieldErrors["replacementReadiness"] = readinessState.error;
  }

  const replacementReadiness = readinessState.value;

  if (!draft.acknowledgment) {
    fieldErrors["acknowledgment"] = "acknowledgment_required";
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
) => {
  const fieldErrors: Record<string, RequestFieldErrorReason> = {};
  const companyId = draft.companyId.trim();

  if (companyId.length === 0) {
    fieldErrors["companyId"] = "choose_placement_company";
  } else if (!allowedCompanyIds.some((id) => id === companyId)) {
    fieldErrors["companyId"] = "choose_company_from_records";
  }

  const subject = draft.subject.trim();

  if (subject.length < concernSubjectMinLength) {
    fieldErrors["subject"] = "subject_too_short";
  } else if (subject.length > concernSubjectMaxLength) {
    fieldErrors["subject"] = "subject_too_long";
  }

  const details = draft.details.trim();

  if (details.length < concernDetailsMinLength) {
    fieldErrors["details"] = "details_too_short";
  } else if (details.length > concernDetailsMaxLength) {
    fieldErrors["details"] = "details_too_long";
  }

  if (!draft.acknowledgment) {
    fieldErrors["acknowledgment"] = "concern_acknowledgment_required";
  }

  if (Object.keys(fieldErrors).length > 0) {
    return { fieldErrors, value: null };
  }

  return {
    fieldErrors,
    value: { companyId, details, subject },
  };
};

const isJsonRecord = (
  value: Schema.Json | undefined
): value is Schema.JsonObject => Predicate.isObject(value);

export const unknownRecordOf = (value: Schema.Json | undefined) =>
  isJsonRecord(value) ? value : null;

export const stringRecordOf = (value: Schema.Json | undefined) => {
  const record = unknownRecordOf(value);

  if (record === null) {
    return null;
  }

  const entries: [string, string][] = [];

  for (const [key, raw] of Object.entries(record)) {
    if (Predicate.isString(raw)) {
      entries.push([key, raw]);
    }
  }

  return entries.length === 0 ? null : Object.fromEntries(entries);
};

export const placementProposedChangesOf = (value: Schema.Json | undefined) => {
  const record = unknownRecordOf(value);
  const category = record?.["category"];
  const effectiveDate = record?.["effectiveDate"];
  const readiness = record?.["replacementReadiness"];

  return {
    category:
      Predicate.isString(category) && category.length > 0 ? category : null,
    effectiveDate:
      Predicate.isString(effectiveDate) && effectiveDate.length > 0
        ? effectiveDate
        : null,
    replacementReadiness:
      Predicate.isString(readiness) && readiness.length > 0 ? readiness : null,
  };
};

export const placementPreviousSnapshotOf = (value: Schema.Json | undefined) => {
  const record = unknownRecordOf(value);

  if (record === null) {
    return null;
  }

  const read = (key: string) => {
    const raw = record[key];

    return Predicate.isString(raw) && raw.length > 0 ? raw : null;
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
) => {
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

type AccountCorrectionProtectedField =
  | "birthday"
  | "email"
  | "employeeId"
  | "extensionName"
  | "gender"
  | "givenName"
  | "middleName"
  | "studentId"
  | "surname";

const staffCorrectionFields: readonly AccountCorrectionProtectedField[] = [
  "employeeId",
  "givenName",
  "middleName",
  "surname",
  "extensionName",
  "email",
];

const correctionFieldsByRole: Record<
  AccountCorrectionRole,
  readonly AccountCorrectionProtectedField[]
> = {
  adviser: staffCorrectionFields,
  auditor: staffCorrectionFields,
  company_representative: [
    "givenName",
    "middleName",
    "surname",
    "extensionName",
    "email",
  ],
  student: [
    "studentId",
    "givenName",
    "middleName",
    "surname",
    "extensionName",
    "birthday",
    "gender",
    "email",
  ],
};

const requiredCorrectionReasons: Record<
  AccountCorrectionProtectedField,
  string | null
> = {
  birthday: null,
  email: "email_required",
  employeeId: null,
  extensionName: null,
  gender: null,
  givenName: "given_name_required",
  middleName: null,
  studentId: "student_id_required",
  surname: "surname_required",
};

const correctionEmailPattern = /^[^\s@]+@[^\s@]+\.[^\s@]+$/u;
const correctionStudentIdPattern = /^[0-9]{8}$/u;

const correctionFieldProblems: Record<
  AccountCorrectionProtectedField,
  (raw: string) => string | null
> = {
  birthday: (raw) => (isValidDateOnly(raw) ? null : "enter_valid_birthday"),
  email: (raw) => {
    if (raw.length === 0) {
      return "enter_email_address";
    }

    return correctionEmailPattern.test(raw)
      ? null
      : "enter_valid_email_address";
  },
  employeeId: (raw) =>
    raw.length > 50 ? "keep_employee_id_to_50_characters" : null,
  extensionName: (raw) =>
    raw.length > 30 ? "keep_extension_name_short" : null,
  gender: (raw) => (raw.length > 50 ? "keep_gender_short" : null),
  givenName: (raw) => {
    if (raw.length === 0) {
      return "enter_given_name";
    }

    return raw.length > 100 ? "keep_given_name_short" : null;
  },
  middleName: (raw) => (raw.length > 100 ? "keep_middle_name_short" : null),
  studentId: (raw) =>
    correctionStudentIdPattern.test(raw) ? null : "enter_8_digits_student_id",
  surname: (raw) => {
    if (raw.length === 0) {
      return "enter_surname";
    }

    return raw.length > 100 ? "keep_surname_short" : null;
  },
};

const correctionFieldChange = (
  current: CorrectionPrefill,
  draft: AccountCorrectionDraftValues,
  field: AccountCorrectionProtectedField
) => {
  const inputValue = draft[field];

  if (inputValue === undefined) {
    return null;
  }

  const trimmed = inputValue.trim();
  const raw = field === "email" ? trimmed.toLowerCase() : trimmed;
  const currentValue = current[field];

  if (raw.length === 0) {
    const requiredReason = requiredCorrectionReasons[field];

    if (requiredReason === null) {
      return null;
    }

    return { field, kind: "error" as const, reason: requiredReason };
  }

  if (raw === currentValue.trim()) {
    return null;
  }

  const problem = correctionFieldProblems[field](raw);

  if (problem !== null) {
    return { field, kind: "error" as const, reason: problem };
  }

  return { currentValue, field, kind: "change" as const, raw };
};

export const buildAccountCorrectionRequest = (input: {
  current: CorrectionPrefill;
  draft: AccountCorrectionDraftValues;
  role: AccountCorrectionRole;
}) => {
  const fieldErrors: Record<string, string> = {};
  const proposedChanges: Record<string, string> = {};
  const previousValues: Record<string, string> = {};

  for (const field of correctionFieldsByRole[input.role]) {
    const change = correctionFieldChange(input.current, input.draft, field);

    if (change === null) {
      continue;
    }

    if (change.kind === "error") {
      fieldErrors[change.field] = change.reason;
    } else {
      proposedChanges[change.field] = change.raw;
      previousValues[change.field] = change.currentValue;
    }
  }

  const reason = (input.draft.reason ?? "").trim();

  if (reason.length < 10) {
    fieldErrors["reason"] = "reason_too_short";
  } else if (reason.length > 1000) {
    fieldErrors["reason"] = "keep_reason_to_1000_characters_or_fewer";
  }

  if (
    Object.keys(fieldErrors).length === 0 &&
    Object.keys(proposedChanges).length === 0
  ) {
    fieldErrors["reason"] = "no_change_with_reason";
  }

  return { fieldErrors, previousValues, proposedChanges };
};

export const previewText = (value: string, limit = 90) => {
  const compact = value.replaceAll(/\s+/gu, " ").trim();

  if (compact.length <= limit) {
    return compact;
  }

  return `${compact.slice(0, limit - 1)}…`;
};

export const concernContactsFromSetting = (value: Schema.Json | undefined) => {
  const record = unknownRecordOf(value);
  let items: readonly (Schema.Json | undefined)[] = [];

  if (Array.isArray(value)) {
    items = value;
  } else if (record !== null) {
    items = [value];
  }

  const contacts: ConcernUrgentContact[] = [];

  for (const item of items) {
    const fields = unknownRecordOf(item);

    if (fields === null) {
      continue;
    }

    const labelRaw = fields["label"];
    const contactRaw = fields["contact"] ?? fields["value"];
    const label = Predicate.isString(labelRaw) ? labelRaw.trim() : "";
    const contact = Predicate.isString(contactRaw) ? contactRaw.trim() : "";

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
