import type {
  ApplicationRow,
  OfferAcceptanceConfirmation,
  OfferRow,
} from "@core/modules/applications/domain/application";
import type {
  ApplicationStatus,
  InterviewMode,
} from "@core/modules/applications/domain/application-policy";
import type { Actor } from "@core/shared/actor";

export interface ApplyInput {
  actorId: string;
  consent: boolean;
  coverNote?: string | null;
  endorsementDocumentId: string;
  postingId: string;
  resumeDocumentId: string;
  sharingAcknowledged?: boolean;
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
