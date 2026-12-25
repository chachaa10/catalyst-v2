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
  recruitmentDecisions.some((decision) => decision === value);

export const isRecruitmentReviewKind = (
  value: string
): value is RecruitmentReviewKind =>
  recruitmentReviewKinds.some((kind) => kind === value);

export const recruitmentReasonMinLength = 5;
export const recruitmentReasonMaxLength = 2000;
export const recruitmentEvidenceLimit = 8;

export const statusForDecision = (decision: RecruitmentDecision) => {
  if (decision === "approve") {
    return "approved";
  }

  if (decision === "reject") {
    return "rejected";
  }

  return "returned";
};

export const closesRequest = (decision: RecruitmentDecision) =>
  decision !== "return";

export interface ReviewRequestFacts {
  company_managerId: string | null;

  conflicted: boolean;
  closedAt: Date | null;
  latestStatus: RecruitmentSubmissionStatus | null;

  requestId: string;
}

export const canDecideRequest = (
  request: ReviewRequestFacts,
  company_managerId: string
) =>
  request.closedAt === null && request.company_managerId === company_managerId;

export const canClaimRequest = (
  request: ReviewRequestFacts,
  company_managerId: string
) =>
  request.closedAt === null &&
  request.company_managerId === null &&
  !request.conflicted &&
  company_managerId.length > 0;

export const canAssignRequest = (request: ReviewRequestFacts) =>
  request.closedAt === null && request.company_managerId === null;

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
  "representative_vacant",
  "evidence_restricted",
] as const;

export type RecruitmentGateCode = (typeof recruitmentGateCodes)[number];

export interface RecruitmentGate {
  allowed: boolean;
  code: RecruitmentGateCode;
}

const gateCodes: Record<
  RecruitmentReviewKind,
  {
    missing: RecruitmentGateCode;
    statuses: Record<RecruitmentSubmissionStatus, RecruitmentGateCode>;
  }
> = {
  company_registration: {
    missing: "company_review_missing",
    statuses: {
      approved: "allowed",
      in_review: "company_review_open",
      rejected: "company_review_rejected",
      returned: "company_review_returned",
    },
  },
  representative_authority: {
    missing: "representative_review_missing",
    statuses: {
      approved: "allowed",
      in_review: "representative_review_open",
      rejected: "representative_review_rejected",
      returned: "representative_review_returned",
    },
  },
};

const reviewGateCode = (
  status: RecruitmentSubmissionStatus | null,
  kind: RecruitmentReviewKind
) => {
  const codes = gateCodes[kind];

  return status === null ? codes.missing : codes.statuses[status];
};

export const evaluateRecruitmentGate = (input: {
  companyReview: RecruitmentSubmissionStatus | null;
  companySuspended: boolean;
  companyVacant?: boolean;
  evidenceRestricted: boolean;
  membershipActive: boolean;
  representativeReview: RecruitmentSubmissionStatus | null;
}) => {
  if (input.companySuspended) {
    return { allowed: false, code: "company_suspended" };
  }

  if (input.companyVacant === true) {
    return { allowed: false, code: "representative_vacant" };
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

  if (input.evidenceRestricted) {
    return { allowed: false, code: "evidence_restricted" };
  }

  return { allowed: true, code: "allowed" };
};

export const recruitmentGateMessage = (code: RecruitmentGateCode) => {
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
    representative_vacant:
      "The company has no active representative. Recruitment is paused until a successor is approved.",
    evidence_restricted:
      "The company needs to renew expired evidence before recruiting.",
  };

  return messages[code];
};
