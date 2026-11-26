/**
 * The application aggregate from the LCC OJT baseline.
 * An accepted offer is not clearance to start. Only the adviser clears the
 * initial folder. One posting and one student hold one active application.
 */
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

/** The application state that blocks a second application. */
export const activeApplicationStatuses: readonly ApplicationStatus[] = [
  "submitted",
  "under_review",
  "shortlisted",
  "interview",
  "offered",
  "accepted",
];

export const isActiveApplication = (status: ApplicationStatus): boolean =>
  activeApplicationStatuses.includes(status);

/**
 * The transition table.
 * An accepted offer is final. A withdrawal stops an open record.
 */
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

export const canTransition = (
  from: ApplicationStatus,
  to: ApplicationStatus
): boolean => transitions[from].includes(to);

/** The employer actions on an application. */
export const employerReviewStatuses: readonly ApplicationStatus[] = [
  "under_review",
  "shortlisted",
  "interview",
  "rejected",
];

/** The facts that the eligibility check reads. */
export interface EligibilityFacts {
  activePlacement: boolean;
  enrolledInTerm: boolean;
  ojtStartYear: number;
  postingProgramId: string;
  profileProgramId: string;
  yearLevel: number;
}

/**
 * The eligibility check.
 * A student applies inside the own program, at or above the OJT year level,
 * while enrolled in the active term, and without an active placement.
 */
export const eligibilityProblems = (facts: EligibilityFacts): string[] => {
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

/** An offer needs a future response deadline. */
export const offerDeadlineIsValid = (
  deadline: Date,
  now: Date = new Date()
): boolean => deadline.getTime() > now.getTime();

export const offerIsExpired = (
  offer: { responseDeadline: Date; status: OfferStatus },
  now: Date = new Date()
): boolean =>
  offer.status === "open" && offer.responseDeadline.getTime() < now.getTime();

/**
 * The sweep that returns an unaccepted offer to the shortlist.
 * Only an open offer with a deadline before the cutoff expires. An accepted, a
 * declined, and a withdrawn offer keep their state. The row stays for history.
 */
export interface ExpirableOffer {
  applicationStatus: ApplicationStatus;
  offerId: string;
  offerStatus: OfferStatus;
  responseDeadline: Date;
}

export const isExpiredOffer = (offer: ExpirableOffer, now: Date): boolean =>
  offer.offerStatus === "open" &&
  offer.responseDeadline.getTime() < now.getTime() &&
  offer.applicationStatus === "offered";

/** An expired offer returns the application to the shortlist. */
export const statusAfterExpiry = (
  status: ApplicationStatus
): ApplicationStatus =>
  canTransition(status, "shortlisted") ? "shortlisted" : status;

export const reasonMinLength = 5;
export const reasonMaxLength = 500;
