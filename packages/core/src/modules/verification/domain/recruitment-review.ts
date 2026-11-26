/**
 * The recruitment checks from the LCC OJT baseline.
 * The Company Auditor approves the company and each person who acts for it.
 * The two checks are separate requests with one decision owner each.
 */
export const recruitmentReviewKinds = [
  "company_registration",
  "representative_authority",
] as const;

export type RecruitmentReviewKind = (typeof recruitmentReviewKinds)[number];

export const recruitmentReviewKindLabels: Record<
  RecruitmentReviewKind,
  string
> = {
  company_registration: "Company registration",
  representative_authority: "Representative authority",
};

export const recruitmentSubmissionStatuses = [
  "in_review",
  "returned",
  "approved",
  "rejected",
] as const;

export type RecruitmentSubmissionStatus =
  (typeof recruitmentSubmissionStatuses)[number];

export const recruitmentDecisions = ["approve", "return", "reject"] as const;

export type RecruitmentDecision = (typeof recruitmentDecisions)[number];

export const isRecruitmentDecision = (
  value: string
): value is RecruitmentDecision =>
  (recruitmentDecisions as readonly string[]).includes(value);

export const isRecruitmentReviewKind = (
  value: string
): value is RecruitmentReviewKind =>
  (recruitmentReviewKinds as readonly string[]).includes(value);

export const recruitmentReasonMinLength = 5;
export const recruitmentReasonMaxLength = 2000;
export const recruitmentEvidenceLimit = 8;

/** The submission state that one auditor decision writes. */
export const statusForDecision = (
  decision: RecruitmentDecision
): RecruitmentSubmissionStatus => {
  if (decision === "approve") {
    return "approved";
  }
  if (decision === "reject") {
    return "rejected";
  }
  return "returned";
};

/**
 * A returned submission keeps the request open, so the correction stays in it.
 * A rejection ends the request.
 */
export const closesRequest = (decision: RecruitmentDecision): boolean =>
  decision !== "return";

/** One request, reduced to what the assignment and decision rules read. */
export interface ReviewRequestFacts {
  auditorId: string | null;
  /** The request holds a declared conflict for this auditor. */
  conflicted: boolean;
  closedAt: Date | null;
  latestStatus: RecruitmentSubmissionStatus | null;
  /** Set when an auditor or the admin puts another auditor on the request. */
  requestId: string;
}

/**
 * A request takes a new submission while it is open.
 * A decided request is closed, so a later correction needs a new request.
 */
export const acceptsSubmission = (request: ReviewRequestFacts): boolean =>
  request.closedAt === null;

/** Only the assigned auditor decides. */
export const canDecideRequest = (
  request: ReviewRequestFacts,
  auditorId: string
): boolean => request.closedAt === null && request.auditorId === auditorId;

/** The first claim wins. A conflict blocks the claim. */
export const canClaimRequest = (
  request: ReviewRequestFacts,
  auditorId: string
): boolean =>
  request.closedAt === null &&
  request.auditorId === null &&
  !request.conflicted &&
  auditorId.length > 0;

/** The admin assigns an unclaimed request. */
export const canAssignRequest = (request: ReviewRequestFacts): boolean =>
  request.closedAt === null && request.auditorId === null;

/** Read access before a claim, and the claim itself, both need no conflict. */
export const hasConflict = (request: ReviewRequestFacts): boolean =>
  request.conflicted;

export const nextRevision = (current: number | null): number =>
  (current ?? 0) + 1;

/** The gate codes explain why an employer cannot recruit yet. */
export const recruitmentGateCodes = [
  "allowed",
  "company_suspended",
  "membership_inactive",
  "company_review_missing",
  "company_review_open",
  "company_review_returned",
  "company_review_rejected",
  "representative_review_missing",
  "representative_review_open",
  "representative_review_returned",
  "representative_review_rejected",
] as const;

export type RecruitmentGateCode = (typeof recruitmentGateCodes)[number];

export interface RecruitmentGate {
  allowed: boolean;
  code: RecruitmentGateCode;
}

const reviewGateCode = (
  status: RecruitmentSubmissionStatus | null,
  kind: RecruitmentReviewKind
): RecruitmentGateCode => {
  const prefix =
    kind === "company_registration"
      ? "company_review"
      : "representative_review";
  if (status === "approved") {
    return "allowed";
  }
  if (status === null) {
    return `${prefix}_missing` as RecruitmentGateCode;
  }
  return `${prefix}_${status === "in_review" ? "open" : status}` as RecruitmentGateCode;
};

/**
 * The company and one representative both need approval before the person can
 * recruit in Catalyst. A suspended company cannot publish or receive applications.
 */
export const evaluateRecruitmentGate = (input: {
  companyReview: RecruitmentSubmissionStatus | null;
  companySuspended: boolean;
  membershipActive: boolean;
  representativeReview: RecruitmentSubmissionStatus | null;
}): RecruitmentGate => {
  if (input.companySuspended) {
    return { allowed: false, code: "company_suspended" };
  }
  if (!input.membershipActive) {
    return { allowed: false, code: "membership_inactive" };
  }
  const company = reviewGateCode(input.companyReview, "company_registration");
  if (company !== "allowed") {
    return { allowed: false, code: company };
  }
  const representative = reviewGateCode(
    input.representativeReview,
    "representative_authority"
  );
  if (representative !== "allowed") {
    return { allowed: false, code: representative };
  }
  return { allowed: true, code: "allowed" };
};

/** A short message for the employer. It names the next step, not a person. */
export const recruitmentGateMessage = (code: RecruitmentGateCode): string => {
  const messages: Record<RecruitmentGateCode, string> = {
    allowed: "The company can recruit.",
    company_review_missing:
      "The Company Auditor has not seen the company registration evidence.",
    company_review_open:
      "The Company Auditor is still reviewing the company registration.",
    company_review_rejected:
      "The Company Auditor rejected the company registration. Correct the evidence.",
    company_review_returned:
      "The Company Auditor returned the company registration. Correct the evidence.",
    company_suspended: "The school suspended recruitment for this company.",
    membership_inactive:
      "An active company membership is needed to act for the company.",
    representative_review_missing:
      "The Company Auditor has not seen this representative's authority.",
    representative_review_open:
      "The Company Auditor is still reviewing this representative's authority.",
    representative_review_rejected:
      "The Company Auditor rejected this representative's authority.",
    representative_review_returned:
      "The Company Auditor returned this representative's authority. Correct the evidence.",
  };
  return messages[code];
};
