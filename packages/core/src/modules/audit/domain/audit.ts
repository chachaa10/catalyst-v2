export const auditOutcomes = ["done", "denied", "failed"] as const;

export type AuditOutcome = (typeof auditOutcomes)[number];

export interface AuditMetadata {
  readonly [key: string]: AuditMetadataValue;
}

export type AuditMetadataValue =
  | boolean
  | number
  | string
  | readonly AuditMetadataValue[]
  | AuditMetadata
  | null;

export interface AuditInput {
  action: string;
  actorId: string | null;
  actorRole: string | null;
  metadata?: AuditMetadata | null;
  outcome: AuditOutcome;
  previousValues?: AuditMetadata | null;
  reason?: string | null;
  requestId?: string | null;
  targetId?: string | null;
  targetType: string;
}

export interface AuditRow {
  action: string;
  actorId: string | null;
  actorName: string | null;
  actorRole: string | null;
  archivedAt: Date | null;
  createdAt: Date;
  id: string;
  metadata: AuditMetadata | null;
  outcome: AuditOutcome;
  reason: string | null;
  requestId: string | null;
  targetId: string | null;
  targetType: string;
}

export interface AuditPage {
  rows: AuditRow[];
  total: number;
}

export interface AuditFilter {
  action?: string;
  actorId?: string;
  from?: string;
  outcome?: string;
  targetId?: string;
  targetType?: string;
  to?: string;
}

export const auditReasonMaxLength = 500;

export const auditSensitiveReads = [
  "student_record",
  "resume",
  "cover_letter",
  "company_document",
  "document_submission",
  "report_export",
  "weekly_report",
  "time_record",
] as const;

export type AuditSensitiveRead = (typeof auditSensitiveReads)[number];

export const auditTargetTypes = [
  "account_correction_request",
  "adviser_assignment",
  "announcement",
  "application",
  "communication_thread",
  "company",
  "company_change_request",
  "company_complaint",
  "company_document",
  "company_representative",
  "company_verification_review",
  "daily_journal",
  "document_submission",
  "employer_claim",
  "enrollment",
  "external_placement_request",
  "file",
  "institution",
  "offer",
  "placement",
  "placement_change_request",
  "policy_document",
  "posting",
  "privacy_request",
  "program",
  "academic_term",
  "requirement",
  "section",
  "time_record",
  "user",
  "verification_request",
  "weekly_report",
] as const;

export type AuditTargetType = (typeof auditTargetTypes)[number];

export const trimReason = (reason: string | null | undefined) => {
  if (reason === null || reason === undefined || reason.length === 0) {
    return null;
  }

  const text = reason.trim();

  if (text.length === 0) {
    return null;
  }

  return text.slice(0, auditReasonMaxLength);
};
