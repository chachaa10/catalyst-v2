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
  "moa",
  "evaluation",
  "report_export",
  "clearance_folder",
  "narrative_report",
  "war_submission",
] as const;

export type AuditSensitiveRead = (typeof auditSensitiveReads)[number];

export const auditTargetTypes = [
  "account",
  "accreditation",
  "announcement",
  "application",
  "case",
  "company",
  "company_document",
  "completion",
  "course",
  "data_request",
  "document",
  "evaluation",
  "holiday",
  "invitation",
  "membership",
  "moa",
  "offer",
  "permission",
  "clearance_submission",
  "journal_entry",
  "narrative_report",
  "placement",
  "posting",
  "program",
  "recruitment_review",
  "report",
  "section",
  "section_course",
  "student",
  "term",
  "time_entry",
  "user",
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
