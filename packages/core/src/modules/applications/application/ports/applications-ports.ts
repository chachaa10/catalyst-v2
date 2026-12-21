import type {
  ApplicationDetail,
  ApplicationRow,
  OfferAcceptanceConfirmation,
  OfferRow,
} from "@core/modules/applications/domain/application";
import type {
  ApplicationStatus,
  InterviewMode,
} from "@core/modules/applications/domain/application-policy";
import type {
  AuditMetadata,
  AuditOutcome,
} from "@core/modules/audit/audit.public";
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
}

export interface InterviewInput {
  applicationId: string;
  mode: InterviewMode;
  notes: string | null;
  scheduledAt: Date;
}

export interface ApplicationsQuery {
  actor: Actor;
  search: string;
  status?: ApplicationStatus;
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

export interface OfferResponseValue {
  application: ApplicationRow;
  confirmation: OfferAcceptanceConfirmation | null;
  offer: OfferRow;
}

export interface OfferResponseOutcome extends OfferResponseValue {
  readonly auditEvents: readonly ApplicationAuditEvent[];
}

export interface OfferMutationValue {
  application: ApplicationRow;
  offer: OfferRow;
}

export interface OfferMutationOutcome extends OfferMutationValue {
  readonly auditEvents: readonly ApplicationAuditEvent[];
}

export interface ReviewedApplication {
  readonly application: ApplicationDetail;
  readonly auditEvents: readonly ApplicationAuditEvent[];
}
