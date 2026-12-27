import type {
  ApplicationDetail,
  ApplicationRow,
  OfferAcceptanceConfirmation,
  OfferExtensionRequestView,
  OfferRow,
  OfferTargetWarning,
  StudentApplicationDetail,
} from "@core/modules/applications/domain/application";
import type {
  ApplicationOutcome,
  ApplicationStatus,
  EmployerBulkReviewStatus,
  InterviewMode,
} from "@core/modules/applications/domain/application-policy";
import type {
  AuditMetadata,
  AuditOutcome,
} from "@core/modules/audit/audit.public";
import type { InternalPlacement } from "@core/modules/placements/placements.public";
import type { Actor } from "@core/shared/actor";

export interface ApplicationAuditEvent {
  readonly action: string;
  readonly actorId: string | null;
  readonly actorRole: string | null;
  readonly metadata?: AuditMetadata | null;
  readonly outcome: AuditOutcome;
  readonly reason?: string | null;
  readonly requestId?: string | null;
  readonly targetId?: string | null;
  readonly targetType: string;
}

export interface ApplyInput {
  actorId: string;
  consent: boolean;
  coverNote?: string | null;
  endorsementDocumentId: string;
  postingId: string;
  resumeDocumentId: string;
  sharingAcknowledged?: boolean;
}

export interface AppliedApplication {
  readonly application: ApplicationRow;
  readonly auditEvents: readonly ApplicationAuditEvent[];
}

export interface WithdrawnApplication {
  readonly application: ApplicationRow;
  readonly auditEvents: readonly ApplicationAuditEvent[];
  readonly interviewNotices?: readonly CancelledInterviewNoticeFacts[];
}

export interface InterviewInput {
  applicationId: string;
  mode: InterviewMode;
  notes: string | null;
  scheduledAt: Date;
}

export interface InterviewNoticeFacts {
  readonly alternativeStartsAt?: string | null | undefined;
  readonly applicationId: string;
  readonly companyName: string;
  readonly originalScheduledAt?: string | null | undefined;
  readonly reason?: string | null | undefined;
  readonly representatives: readonly ApplicationNoticeRecipient[];
  readonly role: string;
  readonly scheduledAt: string;
  readonly student: ApplicationNoticeRecipient;
}

export interface CancelledInterviewNoticeFacts extends InterviewNoticeFacts {
  readonly cancelKind: string;
  readonly roundId: string;
  readonly roundNumber: number;
}

export interface InterviewRoundMutationOutcome {
  readonly previousInterview?:
    | { durationMinutes: number; title: string | null; scheduledAt: string }
    | undefined;
  readonly application: ApplicationDetail;
  readonly auditEvents: readonly ApplicationAuditEvent[];
  readonly notice: InterviewNoticeFacts | null;
}

export interface InterviewCancellationNoticeOutcome {
  readonly application: ApplicationDetail;
  readonly auditEvents: readonly ApplicationAuditEvent[];
  readonly cancelledInterviews: readonly CancelledInterviewNoticeFacts[];
}

export interface StudentInterviewMutationOutcome {
  readonly application: StudentApplicationDetail;
  readonly auditEvents: readonly ApplicationAuditEvent[];
  readonly notice: InterviewNoticeFacts | null;
}

export interface ApplicationsQuery {
  actor: Actor;
  branchId?: string | undefined;
  outcome?: ApplicationOutcome | undefined;
  postingId?: string | undefined;
  read?: "read" | "unread" | undefined;
  search: string;
  status?: ApplicationStatus;
}

export interface BulkReviewDecisionInput {
  applicationId: string;
  expectedOutcome?: ApplicationOutcome | undefined;
  expectedRecordVersion?: number | undefined;
}

export interface BulkReviewResultItem {
  applicationId: string;
  currentOutcome: ApplicationOutcome | null;
  currentRecordVersion: number | null;
  outcome: ApplicationOutcome | null;
  result: "skipped" | "updated";
  reason:
    | "changed"
    | "not_found"
    | "review_transition_invalid"
    | "status_unchanged"
    | "withdrawn_application"
    | null;
  studentName: string | null;
}

export interface ApplicationNoticeRecipient {
  email: string;
  userId: string;
}

export interface BulkReviewNotice {
  applicationId: string;
  companyName: string;
  outcome: ApplicationOutcome;
  recipient: ApplicationNoticeRecipient;
  role: string;
}

export interface BulkReviewOutcome {
  readonly auditEvents: readonly ApplicationAuditEvent[];
  readonly batchId: string;
  readonly interviewNotices?: readonly CancelledInterviewNoticeFacts[];
  readonly notices: readonly BulkReviewNotice[];
  readonly results: readonly BulkReviewResultItem[];
  readonly status: EmployerBulkReviewStatus;
}

export interface BulkReviewInput {
  actor: Actor;
  items: readonly BulkReviewDecisionInput[];
  now: Date;
  postingId: string;
  reason: string | null;
  status: EmployerBulkReviewStatus;
}

export interface ReviewedApplication {
  readonly application: ApplicationDetail;
  readonly auditEvents: readonly ApplicationAuditEvent[];
  readonly interviewNotices?: readonly CancelledInterviewNoticeFacts[];
  readonly notice: {
    companyName: string;
    recipient: ApplicationNoticeRecipient;
    role: string;
  } | null;
  readonly status: ApplicationStatus;
}

export interface EmployerApplicationDocumentDownload {
  fileName: string;
  mimeType: string;
  storageKey: string;
}

export interface ExpiredOfferResult {
  applicationId: string;
  applicationStatus: ApplicationStatus;
  offerId: string;
  responseDeadline: string;
}

export interface ExpiredOfferRecord extends ExpiredOfferResult {
  recipientEmail: string;
  recipientUserId: string;
}

export interface OfferNoticeTarget {
  readonly applicationSlug: string;
  readonly companyName: string;
  readonly offerSlug: string;
  readonly recipientEmail: string;
  readonly recipientUserId: string;
  readonly responseDeadline: string;
  readonly role: string;
}

export interface OfferResponseValue {
  application: ApplicationRow;
  confirmation: OfferAcceptanceConfirmation | null;
  noticeTarget: OfferNoticeTarget | null;
  offer: OfferRow;
}

export interface OfferResponseOutcome extends OfferResponseValue {
  readonly placement: InternalPlacement | null;
  readonly auditEvents: readonly ApplicationAuditEvent[];
  readonly interviewNotices?: readonly CancelledInterviewNoticeFacts[];
}

export interface OfferMutationValue {
  application: ApplicationRow;
  offer: OfferRow;
}

export interface OfferMutationOutcome extends OfferMutationValue {
  readonly auditEvents: readonly ApplicationAuditEvent[];
  readonly noticeTarget: OfferNoticeTarget | null;
  readonly targetWarning: OfferTargetWarning | null;
}

export interface OfferExtensionMutationOutcome {
  readonly application: ApplicationRow;
  readonly auditEvents: readonly ApplicationAuditEvent[];
  readonly companyName: string;
  readonly noticeTarget: OfferNoticeTarget | null;
  readonly offer: OfferRow;
  readonly request: OfferExtensionRequestView;
}

export interface OfferReminderJobRecord {
  readonly applicationSlug: string;
  readonly companyName: string;
  readonly deadline: string;
  readonly id: string;
  readonly kind: string;
  readonly offerSlug: string;
  readonly recipientEmail: string;
  readonly recipientUserId: string;
  readonly role: string;
}

export interface OfferReminderNoticeRecord {
  readonly applicationSlug: string;
  readonly companyName: string;
  readonly deadline: string;
  readonly kind: string;
  readonly offerSlug: string;
  readonly recipientEmail: string;
  readonly recipientUserId: string;
  readonly role: string;
}

export interface OfferGateFacts {
  readonly companySlug: string;
  readonly offeredById: string;
}
