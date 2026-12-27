export const applicationStatuses = [
  "submitted",
  "under_review",
  "shortlisted",
  "interview",
  "offered",
  "accepted",
  "expired",
  "rejected",
  "withdrawn",
] as const;

export type ApplicationStatus = (typeof applicationStatuses)[number];

export const applicationOutcomes = [
  "submitted",
  "under_review",
  "shortlisted",
  "offered",
  "offer_accepted",
  "offer_declined",
  "rejected",
  "withdrawn",
  "closed",
  "expired",
] as const;

export type ApplicationOutcome = (typeof applicationOutcomes)[number];

export const revokedEmployerAccessOutcomes: readonly ApplicationOutcome[] = [
  "rejected",
  "withdrawn",
  "closed",
];

export const employerAccessRevoked = (outcome: ApplicationOutcome) =>
  revokedEmployerAccessOutcomes.includes(outcome);

export const employerBulkReviewStatuses = [
  "under_review",
  "shortlisted",
  "rejected",
] as const;

export type EmployerBulkReviewStatus =
  (typeof employerBulkReviewStatuses)[number];

export const offerStatuses = [
  "open",
  "accepted",
  "declined",
  "expired",
  "withdrawn",
] as const;

export type OfferStatus = (typeof offerStatuses)[number];

export const interviewModes = ["onsite", "phone", "video"] as const;

export type InterviewMode = (typeof interviewModes)[number];

export const interviewAttendanceOutcomes = ["completed", "absent"] as const;

export type InterviewAttendanceOutcome =
  (typeof interviewAttendanceOutcomes)[number];

export const interviewRescheduleStatuses = [
  "pending",
  "approved",
  "alternative_proposed",
  "declined",
  "withdrawn",
  "cancelled",
] as const;

export type InterviewRescheduleStatus =
  (typeof interviewRescheduleStatuses)[number];

export const interviewCancellationKinds = [
  "withdrawal",
  "rejection",
  "competing_closure",
  "takedown",
  "vacancy",
  "representative",
] as const;

export type InterviewCancellationKind =
  (typeof interviewCancellationKinds)[number];

export const defaultInterviewDurationMinutes = 30;
export const minInterviewDurationMinutes = 5;
export const maxInterviewDurationMinutes = 480;
export const interviewReminderLeadMinutes = [1440, 60] as const;
export const interviewTitleMaxLength = 160;
export const interviewInstructionsMaxLength = 2000;
export const interviewLocationMaxLength = 300;
export const interviewPhoneContactMaxLength = 80;
export const interviewVideoLinkMaxLength = 500;

export const activeApplicationStatuses: readonly ApplicationStatus[] = [
  "submitted",
  "under_review",
  "shortlisted",
  "interview",
  "offered",
  "accepted",
];

export const isActiveApplication = (status: ApplicationStatus) =>
  activeApplicationStatuses.includes(status);

const transitions: Record<ApplicationStatus, readonly ApplicationStatus[]> = {
  accepted: [],
  expired: ["offered"],
  interview: ["offered", "rejected", "withdrawn"],
  offered: ["accepted", "expired", "shortlisted", "rejected", "withdrawn"],
  rejected: [],
  shortlisted: ["interview", "offered", "rejected", "withdrawn"],
  submitted: [
    "under_review",
    "shortlisted",
    "interview",
    "offered",
    "rejected",
    "withdrawn",
  ],
  under_review: [
    "shortlisted",
    "interview",
    "offered",
    "rejected",
    "withdrawn",
  ],
  withdrawn: [],
};

export const canTransition = (from: ApplicationStatus, to: ApplicationStatus) =>
  transitions[from].includes(to);

export const employerReviewStatuses: readonly ApplicationStatus[] = [
  "under_review",
  "shortlisted",
  "interview",
  "rejected",
];

export interface EligibilityFacts {
  activePlacement: boolean;
  enrolledInTerm: boolean;
  ojtStartYear: number;
  postingProgramId: string;
  profileProgramId: string;
  yearLevel: number;
}

export const eligibilityProblems = (facts: EligibilityFacts) => {
  const problems: string[] = [];

  if (facts.profileProgramId !== facts.postingProgramId) {
    problems.push("posting_program_mismatch");
  }

  if (facts.yearLevel < facts.ojtStartYear) {
    problems.push("posting_year_level_too_low");
  }

  if (!facts.enrolledInTerm) {
    problems.push("enrollment_required");
  }

  if (facts.activePlacement) {
    problems.push("ongoing_placement_exists");
  }

  return problems;
};

export const consentText =
  "I agree that the company may read my resume and endorsement letter.";

export const sharingAcknowledgmentText =
  "I agree to share my resume, endorsement letter and application details with this employer for this application.";

export const applicationAcknowledgmentVersion = "1";

export const resumeMaxBytes = 5 * 1024 * 1024;

export const endorsementMaxBytes = 10 * 1024 * 1024;

export const coverNoteMaxLength = 1000;

export const offerDeadlineIsValid = (deadline: Date, now: Date = new Date()) =>
  deadline.getTime() > now.getTime();

export const offerIsExpired = (
  offer: { responseDeadline: Date; status: OfferStatus },
  now: Date = new Date()
) =>
  offer.status === "open" && now.getTime() >= offer.responseDeadline.getTime();

interface ExpirableOffer {
  applicationStatus: ApplicationStatus;
  offerId: string;
  offerStatus: OfferStatus;
  responseDeadline: Date;
}

export const isExpiredOffer = (offer: ExpirableOffer, now: Date) =>
  offer.offerStatus === "open" &&
  now.getTime() >= offer.responseDeadline.getTime() &&
  offer.applicationStatus === "offered";

export const statusAfterExpiry = (status: ApplicationStatus) =>
  canTransition(status, "expired") ? "expired" : status;

export const reasonMinLength = 5;
export const reasonMaxLength = 500;
