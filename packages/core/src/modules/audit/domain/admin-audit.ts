import { Predicate } from "effect";

import type {
  AuditFilter,
  AuditMetadata,
  AuditMetadataValue,
  AuditRow,
} from "./audit";

export const adminAuditTargetTypes = [
  "academic_term",
  "account",
  "account_correction_request",
  "access",
  "adviser_assignment",
  "announcement",
  "archive",
  "audit",
  "company",
  "configuration",
  "course",
  "delivery",
  "email",
  "email_job",
  "enrollment",
  "import",
  "institution",
  "invitation",
  "job",
  "membership",
  "notification",
  "policy_document",
  "program",
  "program_cohort_settings",
  "program_hours_target",
  "section",
  "section_course",
  "security",
  "session",
  "setting",
  "system_setting",
  "term",
  "user",
] as const;

export const adminAuditAccessOnlyTargetTypes = ["placement"] as const;

const privateActionPrefixes = [
  "application.",
  "clearance.",
  "company_complaint.",
  "data_request.",
  "document.",
  "evidence.",
  "file.",
  "inbox.",
  "journal.",
  "narrative.",
  "offer.",
  "placement.",
  "privacy_request.",
  "profile.",
  "time_record.",
  "verification.",
  "war.",
  "weekly_report.",
] as const;

export interface AdminAuditVisibility {
  readonly hiddenActionPrefixes: readonly string[];
  readonly targetTypes: readonly string[];
}

export const adminAuditVisibility = {
  hiddenActionPrefixes: privateActionPrefixes,
  targetTypes: adminAuditTargetTypes,
} satisfies AdminAuditVisibility;

const targetTypeSet = new Set<string>(adminAuditTargetTypes);

const accessOnlyTargetTypeSet = new Set<string>(
  adminAuditAccessOnlyTargetTypes
);

export const isAdminAuditTargetType = (value: string) =>
  targetTypeSet.has(value);

export const isAdminAuditAction = (action: string) =>
  !privateActionPrefixes.some((prefix) => action.startsWith(prefix));

export const isAdminAuditRowVisible = (row: {
  readonly action: string;
  readonly outcome: string;
  readonly targetType: string;
}) => {
  if (row.outcome === "denied") {
    return true;
  }

  return (
    isAdminAuditTargetType(row.targetType) && isAdminAuditAction(row.action)
  );
};

export const adminAuditFilterDenied = (filter: AuditFilter) => {
  if (
    filter.targetType !== undefined &&
    filter.targetType.length > 0 &&
    !isAdminAuditTargetType(filter.targetType) &&
    !accessOnlyTargetTypeSet.has(filter.targetType)
  ) {
    return true;
  }

  if (
    filter.action !== undefined &&
    filter.action.length > 0 &&
    !isAdminAuditAction(filter.action) &&
    !(
      filter.targetType === "placement" &&
      filter.action.startsWith("placement.")
    )
  ) {
    return true;
  }

  return false;
};

const sensitiveMetadataKey =
  /(?:password|passcode|secret|token|otp|totp|mfa|recovery|cookie|credential|session|private|confidential|body|content|text|message|journal|entry|accomplishment|concern|feedback|note|description|detail|evidence|attachment|reason|subject|filename|file|document|path|url|link|storage|payload|value|code|pin|hash|birthday|phone|address|transcript|grade|score|salary|essay|answer|response)/iu;

const isMetadataArray = (
  value: AuditMetadataValue
): value is readonly AuditMetadataValue[] => Array.isArray(value);

const isMetadataObject = (value: AuditMetadataValue): value is AuditMetadata =>
  Predicate.isObject(value);

const sanitizeMetadataValue: (
  value: AuditMetadataValue
) => AuditMetadataValue | undefined = (value) => {
  if (isMetadataArray(value)) {
    return value
      .map((item) => sanitizeMetadataValue(item))
      .filter((item): item is AuditMetadataValue => item !== undefined);
  }

  if (isMetadataObject(value)) {
    const entries = Object.entries(value)
      .filter(([key]) => !sensitiveMetadataKey.test(key))
      .flatMap(([key, nested]) => {
        const clean = sanitizeMetadataValue(nested);

        return clean === undefined ? [] : [[key, clean] as const];
      });

    return entries.length === 0 ? undefined : Object.fromEntries(entries);
  }

  return value;
};

export const sanitizeAdminAuditMetadata = (
  metadata: AuditMetadata | null | undefined
) => {
  if (metadata === null || metadata === undefined) {
    return null;
  }

  const clean = sanitizeMetadataValue(metadata);

  return clean !== undefined && isMetadataObject(clean) ? clean : null;
};

const systemDenialReasons = new Set([
  "no permission",
  "out of scope",
  "graduate access restricted",
]);

const sensitiveReasonPattern =
  /(?:password|passcode|secret|token|otp|totp|mfa|one[- ]time|recovery code|credential|journal|message body|private|confidential|sensitive)/iu;

export const sanitizeAdminAuditReason = (
  row: Pick<AuditRow, "reason" | "targetType">
) => {
  const reason = row.reason?.trim() ?? "";

  if (reason.length === 0) {
    return null;
  }

  if (!isAdminAuditTargetType(row.targetType)) {
    return systemDenialReasons.has(reason) ? reason : null;
  }

  return sensitiveReasonPattern.test(reason) ? null : reason;
};

export const adminAuditRow = (row: AuditRow) => ({
  ...row,
  metadata: isAdminAuditTargetType(row.targetType)
    ? sanitizeAdminAuditMetadata(row.metadata)
    : null,
  reason: sanitizeAdminAuditReason(row),
});
