import type {
  ApplicationOutcome,
  ApplicationStatus,
  InterviewAttendanceOutcome,
  InterviewCancellationKind,
  InterviewRescheduleStatus,
  OfferStatus,
} from "./application-policy";

export interface PostingApplicationRequirement {
  instructions: string | null;
  key: string;
  label: string;
}

export interface ApplicationAttemptSummary {
  applicationId: string;
  attemptNumber: number;
  decidedAt: string | null;
  outcome: ApplicationOutcome;
  rejectionReason: string | null;
  submittedAt: string;
  withdrawalReason: string | null;
}

export interface EmployerApplicationApplicant {
  email: string | null;
  fullName: string;
  matchedPreferredSkills: string[];
  matchedRequiredSkills: string[];
  phone: string | null;
  programCode: string;
  programName: string;
  requiredHours: number | null;
  sectionName: string | null;
  skills: string[];
  studentId: string | null;
  yearLevel: number;
}

export interface EmployerApplicationDocument {
  downloadHref: string;
  fileName: string;
  id: string;
  kind: ApplicationRequirementKind;
  label: string;
  uploadedAt: string;
}

export interface ApplicationRow {
  applicationId: string;
  attemptNumber: number;
  branchName: string | null;
  companyName: string;

  submittedAt: string;
  nextStepAt: string | null;
  nextStepNote: string | null;
  offerDeadline: string | null;
  offerStatus: OfferStatus | null;
  outcome: ApplicationOutcome;
  postingId: string;
  postingTitle: string;
  programCode: string;
  readAt: string | null;
  recordVersion: number;
  status: ApplicationStatus;
  studentName: string;
  withdrawalReason: string | null;
  yearLevel: number;
}

export interface ApplicationDetail extends ApplicationRow {
  accessRevoked: boolean;
  applicant: EmployerApplicationApplicant;
  offerId: string | null;
  consentAt: string;
  endorsementDocumentId: string | null;
  branchName: string | null;
  coverNote: string | null;
  documents: EmployerApplicationDocument[];
  interview: StudentInterviewSummary | null;
  interviews?: StudentInterviewSummary[];
  interviewWarnings?: InterviewRoundWarnings | null;
  previousAttempts: ApplicationAttemptSummary[];
  rejectionReason: string | null;
  resumeDocumentId: string;
  submittedDocuments: StudentSubmittedDocument[];
  submittedTerms: StudentApplicationTerms | null;
  timeline: StudentApplicationEvent[];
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
  type: "resume" | "endorsement_letter" | "other";
  uploadedAt: string;
}

export interface StudentDocumentLibrary {
  endorsements: StudentDocumentRef[];
  others: StudentDocumentRef[];
  resumes: StudentDocumentRef[];
}

export const applicationRequirementKinds = [
  "resume",
  "endorsement_letter",
  "additional_document",
] as const;

export type ApplicationRequirementKind =
  (typeof applicationRequirementKinds)[number];

export interface StudentApplicationRequirement {
  instructions: string | null;
  key: string;
  kind: ApplicationRequirementKind;
  label: string;
  required: true;
  source: "posting" | "school";
}

export interface StudentApplyBranch {
  accepting: boolean;
  address: string;
  closedAt: string | null;
  closeReason: string | null;
  id: string;
  target: number;
}

export interface StudentApplyRecipient {
  address: string;
  companyName: string;
  contactEmail: string;
  contactPhone: string;
  representativeName: string | null;
}

export interface StudentApplicationTerms {
  allowanceCategory: string | null;
  allowanceCentavos: number | null;
  allowanceContext: string;
  applicationRequirements: readonly PostingApplicationRequirement[];
  branchId: string | null;
  branchName: string | null;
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
  title: string;
  workArrangement: string;
}

export interface StudentApplicationDraft {
  branchId: string | null;
  branchName: string | null;
  companyName: string;
  coverNote: string;
  endorsementDocumentId: string | null;
  location: string;
  postingSlug: string;
  postingTitle: string;
  requirementFiles: Record<string, string>;
  resumeDocumentId: string | null;
  step: 1 | 2 | 3;
  updatedAt: string;
}

export interface StudentApplicationPreviewDocument {
  document: StudentDocumentRef | null;
  requirement: StudentApplicationRequirement;
  satisfied: boolean;
}

export interface StudentApplicationPreview {
  applicant: StudentApplyApplicant;
  blocked: StudentDocumentBlocker[];
  branch: StudentApplyBranch | null;
  branches: StudentApplyBranch[];
  checklist: StudentApplicationRequirement[];
  contacts: {
    email: string;
    phone: string | null;
  };
  coverNote: string;
  documents: StudentApplicationPreviewDocument[];
  posting: StudentApplyPosting;
  ready: boolean;
  recipient: StudentApplyRecipient;
  terms: StudentApplicationTerms;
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
  "missing_requirement",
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
  allowanceCategory: string | null;
  allowanceCentavos: number | null;
  allowanceContext: string;
  applicationRequirements: readonly PostingApplicationRequirement[];
  branchBased: boolean;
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
  branches: StudentApplyBranch[];
  checklist: StudentApplicationRequirement[];
  defaultEndorsementId: string | null;
  defaultResumeId: string | null;
  documents: StudentDocumentLibrary;
  draft: StudentApplicationDraft | null;
  endorsementRequired: boolean;
  existingApplicationSlug: string | null;
  posting: StudentApplyPosting;
  recipient: StudentApplyRecipient;
  warnings: StudentDocumentBlocker[];
}

export interface InterviewRoundWarnings {
  representativeConflict: boolean;
  studentConflict: boolean;
}

export interface InterviewRescheduleRequestSummary {
  decidedAt?: string | null;
  decisionReason?: string | null;
  id?: string;
  proposedStartsAt?: string | null;
  proposedDurationMinutes?: number | null;
  reason: string | null;
  requestedAt: string;
  requestedByRole?: string;
  alternativeStartsAt?: string | null;
  alternativeDurationMinutes?: number | null;
  status?: InterviewRescheduleStatus;
}

export interface InterviewRoundDetails {
  attendanceNote: string | null;
  attendanceOutcome: InterviewAttendanceOutcome | null;
  attendanceRecordedAt: string | null;
  cancelKind: InterviewCancellationKind | null;
  cancelReason: string | null;
  cancelled: boolean;
  cancelledAt: string | null;
  confirmed: boolean;
  confirmedAt: string | null;
  durationMinutes: number;
  instructions: string | null;
  location: string | null;
  mode: string;
  notes: string | null;
  originalDurationMinutes: number;
  originalStartsAt: string;
  overlapWarnings: InterviewRoundWarnings;
  phoneContact: string | null;
  roundNumber: number;
  rsvpAt: string | null;
  scheduleVersion: number;
  scheduledAt: string;
  title: string | null;
  videoLink: string | null;
}

export interface InterviewRoundSummary extends InterviewRoundDetails {
  id: string;
  pendingReschedule: boolean;
  rescheduleRequests: InterviewRescheduleRequestSummary[];
}

export interface StudentInterviewSummary {
  attendanceNote?: string | null;
  attendanceOutcome?: InterviewAttendanceOutcome | null;
  attendanceRecordedAt?: string | null;
  cancelKind?: InterviewCancellationKind | null;
  cancelReason?: string | null;
  cancelled?: boolean;
  cancelledAt?: string | null;
  confirmed: boolean;
  confirmedAt: string | null;
  durationMinutes?: number;
  id?: string;
  instructions?: string | null;
  location?: string | null;
  mode: string;
  notes: string | null;
  originalDurationMinutes?: number;
  originalStartsAt?: string;
  overlapWarnings?: InterviewRoundWarnings;
  pendingReschedule: boolean;
  phoneContact?: string | null;
  rescheduleRequests: InterviewRescheduleRequestSummary[];
  roundNumber?: number;
  rsvpAt?: string | null;
  scheduleVersion?: number;
  scheduledAt: string;
  title?: string | null;
  videoLink?: string | null;
}

export interface StudentApplicationListItem {
  applicationId: string;
  attemptNumber: number;
  branchName: string | null;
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
  previousAttempts: ApplicationAttemptSummary[];
  programCode: string;
  programName: string;
  reapply: StudentReapplyState;
  status: StudentApplicationStatus;
  submittedAt: string;
  withdrawalReason: string | null;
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
    | "interview_reschedule_decision"
    | "interview_attendance"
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
  kind: ApplicationRequirementKind;
  label: string;
  requirementKey: string | null;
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
  submittedDocuments: StudentSubmittedDocument[];
  submittedTerms: StudentApplicationTerms | null;
  interviewActions: {
    canConfirm: boolean;
    canRequestReschedule: boolean;
  };
  interviews?: StudentInterviewSummary[];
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
