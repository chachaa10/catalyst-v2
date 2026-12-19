export const applicationStatuses = [
  "submitted",
  "under_review",
  "shortlisted",
  "interview",
  "offered",
  "accepted",
  "rejected",
  "withdrawn",
] as const;

export type ApplicationStatus = (typeof applicationStatuses)[number];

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
  interview: ["offered", "rejected", "withdrawn"],
  offered: ["accepted", "shortlisted", "rejected", "withdrawn"],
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
    problems.push("The posting is for another program.");
  }

  if (facts.yearLevel < facts.ojtStartYear) {
    problems.push("The posting needs a higher year level.");
  }

  if (!facts.enrolledInTerm) {
    problems.push("The student is not enrolled in the active term.");
  }

  if (facts.activePlacement) {
    problems.push("The student already holds an active placement.");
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
  offer.status === "open" && offer.responseDeadline.getTime() < now.getTime();

interface ExpirableOffer {
  applicationStatus: ApplicationStatus;
  offerId: string;
  offerStatus: OfferStatus;
  responseDeadline: Date;
}

export const isExpiredOffer = (offer: ExpirableOffer, now: Date) =>
  offer.offerStatus === "open" &&
  offer.responseDeadline.getTime() < now.getTime() &&
  offer.applicationStatus === "offered";

export const statusAfterExpiry = (status: ApplicationStatus) =>
  canTransition(status, "shortlisted") ? "shortlisted" : status;

export const reasonMinLength = 5;
export const reasonMaxLength = 500;
