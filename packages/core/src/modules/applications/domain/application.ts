import type {
  ApplicationStatus,
  InterviewMode,
  OfferStatus,
} from "./application-policy";

/**
 * One application as a list row.
 * The row holds the narrow student fields from the permissions matrix: name,
 * program, and year level. It holds no email and no student ID.
 */
export interface ApplicationRow {
  applicationId: string;
  companyName: string;
  /** ISO 8601. */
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
  /** The current offer, when one exists. A response names this id. */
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
