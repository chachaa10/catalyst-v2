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

export type StudentApplicationStatus =
  | "submitted"
  | "under_review"
  | "shortlisted"
  | "offered"
  | "offer_accepted"
  | "offer_declined"
  | "rejected"
  | "withdrawn"
  | "closed"
  | "expired";

export interface StudentDocumentRef {
  fileName: string;
  id: string;
  isProfileResume: boolean;
  sizeBytes: number;
  type: "resume" | "endorsement_letter";
  uploadedAt: string;
}

export interface StudentDocumentLibrary {
  endorsements: StudentDocumentRef[];
  resumes: StudentDocumentRef[];
}

export const studentApplyBlockerCodes = [
  "already_applied",
  "company_suspended",
  "company_unverified",
  "company_vacant",
  "deadline_passed",
  "enrollment_required",
  "evidence_restricted",
  "missing_endorsement",
  "missing_resume",
  "no_slots",
  "ongoing_placement",
  "ongoing_placement_exists",
  "posting_program_mismatch",
  "posting_taken_down",
  "posting_year_level_too_low",
  "reapply_blocked",
] as const;

export type StudentApplyBlockerCode = (typeof studentApplyBlockerCodes)[number];

export interface StudentDocumentBlocker {
  code: StudentApplyBlockerCode;
  href: string | null;
}

export interface StudentApplyPosting {
  allowanceCentavos: number | null;
  allowanceContext: string;
  companyIndustry: string;
  companyName: string;
  companySlug: string;
  deadline: string;
  description: string;
  eligibleAllPrograms: boolean;
  expectedStartDate: string | null;
  location: string;
  programLabel: string;
  qualifications: string | null;
  responsibilities: string | null;
  schedule: string | null;
  slug: string;
  title: string;
  workArrangement: string;
}

export interface StudentApplyApplicant {
  email: string;
  fullName: string;
  phone: string | null;
  programAbbreviation: string;
  programName: string;
  relevantSkills: string[];
  sectionName: string | null;
  studentId: string | null;
  yearLevel: number;
}

export interface StudentApplyContext {
  applicant: StudentApplyApplicant;
  blocked: StudentDocumentBlocker[];
  defaultEndorsementId: string | null;
  defaultResumeId: string | null;
  documents: StudentDocumentLibrary;
  existingApplicationSlug: string | null;
  posting: StudentApplyPosting;
  warnings: StudentDocumentBlocker[];
}

export interface StudentInterviewSummary {
  cancelled?: boolean;
  cancelledAt?: string | null;
  confirmed: boolean;
  confirmedAt: string | null;
  mode: string;
  notes: string | null;
  pendingReschedule: boolean;
  rescheduleRequests: {
    reason: string | null;
    requestedAt: string;
  }[];
  scheduledAt: string;
}

export interface StudentApplicationListItem {
  applicationId: string;
  canWithdraw: boolean;
  companyName: string;
  companySlug: string;
  interview: StudentInterviewSummary | null;
  location: string;
  nextActor: string;
  nextStepAt: string | null;
  nextStepNote: string | null;
  offerDeadline: string | null;
  offerId: string | null;
  offerStatus: string | null;
  pendingOfferId: string | null;
  postingClosed: boolean;
  postingSlug: string;
  postingTitle: string;
  postingVisible: boolean;
  programCode: string;
  programName: string;
  reapply: StudentReapplyState;
  status: StudentApplicationStatus;
  submittedAt: string;
  yearLevel: number;
}

export interface StudentReapplyState {
  allowed: boolean;
  href: string | null;
  label: string;
  reason: string;
}

export interface StudentApplicationEvent {
  action: string;
  actorName: string | null;
  actorRole: string;
  kind:
    | "submit"
    | "reapply"
    | "review"
    | "interview"
    | "interview_confirm"
    | "interview_reschedule"
    | "offer"
    | "withdraw"
    | "closed"
    | "expire"
    | "other";
  occurredAt: string;
  reason: string | null;
  title: string;
  detail: string | null;
}

export interface StudentSubmittedDocument {
  downloadHref: string;
  fileName: string;
  id: string;
  uploadedAt: string;
}

export interface StudentPlacementConfirmation {
  affectedApplications: string[];
  affectedExternalRequests: string[];
  affectedOffers: string[];
  adviserName: string | null;
  counts: {
    competingApplicationsClosed: number;
    competingOffersWithdrawn: number;
    externalRequestsClosed: number;
  };
  placementId: string;
  placementStatus: string;
  requiredHoursSnapshot: number;
}

export interface StudentApplicationDetail extends StudentApplicationListItem {
  acknowledgedAt: string | null;
  acknowledgmentText: string | null;
  consentAt: string | null;
  consentText: string;
  coverNote: string | null;
  endorsement: StudentSubmittedDocument | null;
  interviewActions: {
    canConfirm: boolean;
    canRequestReschedule: boolean;
  };
  offer: {
    deadline: string;
    href: string;
    id: string;
    respondedAt: string | null;
    status: string;
  } | null;
  placementConfirmation: StudentPlacementConfirmation | null;
  postingExpectedStartDate: string | null;
  postingWorkArrangement: string;
  rejectionReason: string | null;
  resume: StudentSubmittedDocument | null;
  timeline: StudentApplicationEvent[];
}

export interface StudentOfferRow {
  allowanceCentavos: number | null;
  allowanceContext: string;
  applicationId: string;
  applicationStatus: StudentApplicationStatus;
  companyName: string;
  companySlug: string;
  createdAt: string;
  expectedStartDate: string | null;
  id: string;
  location: string;
  responseDeadline: string;
  respondedAt: string | null;
  role: string;
  schedule: string | null;
  senderNote: string | null;
  status: string;
  workArrangement: string;
}

export interface OfferAcceptancePreview {
  blockedReasons: string[];
  canAccept: boolean;
  competingApplications: {
    companyName: string;
    role: string;
    slug: string;
    status: string;
  }[];
  competingOffers: {
    companyName: string;
    role: string;
    slug: string;
    responseDeadline: string;
  }[];
  freeSlotsExcludingThis: number;
  outstandingExternalRequests: {
    companyName: string;
    role: string;
    slug: string;
    status: string;
  }[];
}

export interface StudentOfferDetail extends StudentOfferRow {
  applicationHref: string;
  description: string;
  duties: string;
  preferredSkills: string[];
  preview: OfferAcceptancePreview;
  programLabel: string;
  qualifications: string | null;
  requiredSkills: string[];
}

export interface OfferAcceptanceConfirmation {
  affectedApplications: {
    companyName: string;
    role: string;
    slug: string;
  }[];
  affectedExternalRequests: {
    companyName: string;
    role: string;
    slug: string;
    status: string;
  }[];
  affectedOffers: {
    companyName: string;
    role: string;
    slug: string;
  }[];
  adviserName: string | null;
  applicationId: string;
  applicationStatus: StudentApplicationStatus;
  companyName: string;
  counts: {
    competingApplicationsClosed: number;
    competingOffersWithdrawn: number;
    externalRequestsClosed: number;
  };
  offerId: string;
  offerStatus: string;
  placementId: string;
  placementStatus: string;
  requiredHoursSnapshot: number;
  role: string;
}
