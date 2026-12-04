import type {
  ApplicationStatus,
  InterviewMode,
  OfferStatus,
} from "./application-policy";

export interface ApplicationRow {
  applicationId: string;
  companyName: string;

  submittedAt: string;
  nextStepAt: string | null;
  nextStepNote: string | null;
  offerDeadline: string | null;
  offerStatus: OfferStatus | null;
  postingId: string;
  postingTitle: string;
  programCode: string;
  status: ApplicationStatus;
  studentName: string;
  yearLevel: number;
}

export interface ApplicationDetail extends ApplicationRow {
  offerId: string | null;
  consentAt: string;
  endorsementDocumentId: string | null;
  interview: {
    id: string;
    mode: InterviewMode;
    notes: string | null;
    scheduledAt: string;
  } | null;
  rejectionReason: string | null;
  resumeDocumentId: string;
}

export interface OfferRow {
  applicationId: string;
  id: string;
  responseDeadline: string;
  status: OfferStatus;
}
