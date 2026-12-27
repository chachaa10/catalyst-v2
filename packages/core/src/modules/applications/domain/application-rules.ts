import {
  isPostingTakedownActive,
  postingIntakeProblem,
} from "@core/modules/internships/internships.public";
import type { PostingIntakeFacts } from "@core/modules/internships/internships.public";
import {
  companyEvidenceRestrictedAt,
  evidenceToday,
} from "@core/modules/verification/verification.public";
import type { EvidenceObligationFacts } from "@core/modules/verification/verification.public";

import type {
  StudentApplicationStatus,
  StudentInterviewSummary,
} from "./application";
import { canTransition } from "./application-policy";

export { isPostingTakedownActive } from "@core/modules/internships/internships.public";

type FactId = bigint | string;

export interface CompanyAvailabilityFacts {
  archivedAt: Date | null;
  evidenceObligations?: readonly EvidenceObligationFacts[];
  status: string;
  suspendedAt: Date | null;
  vacantAt?: Date | null;
}

export const companyVacancyActive = (company: CompanyAvailabilityFacts) =>
  company.vacantAt !== null && company.vacantAt !== undefined;

export const companyEvidenceRestrictedFor = (
  company: CompanyAvailabilityFacts,
  now: Date
) =>
  companyEvidenceRestrictedAt(
    company.evidenceObligations ?? [],
    evidenceToday(now)
  );

export type PostingOpenFacts = PostingIntakeFacts;

export const postingOpenProblemFor = (input: {
  branchId?: string | undefined;
  now: Date;
  posting: PostingOpenFacts;
}) => postingIntakeProblem(input.posting, input.now, input.branchId);

export interface EligibilityProgramFacts {
  ojtStartYear: number;
  requiredHoursDefault?: number;
}

export interface EligibilityEnrollmentFacts {
  program: EligibilityProgramFacts;
  programId: FactId;
  status: string;
  term: { status: string };
  yearLevel: number;
}

export interface EligibilityPostingFacts {
  eligibleAllPrograms: boolean;
  postingPrograms: readonly {
    program: { ojtStartYear: number };
    programId: FactId;
  }[];
}

export type EligibilityProblemReason =
  | "ongoing_placement_exists"
  | "enrollment_required"
  | "posting_program_mismatch"
  | "posting_year_level_too_low";

export interface EligibilityProblemRecord {
  reason: EligibilityProblemReason;
  requiredYearLevel?: number;
}

export const eligibilityProblemRecordsFor = (input: {
  enrollment: EligibilityEnrollmentFacts | null;
  hasPlacement: boolean;
  posting: EligibilityPostingFacts;
}) => {
  const { enrollment, posting } = input;
  const problems: EligibilityProblemRecord[] = [];

  if (input.hasPlacement) {
    problems.push({ reason: "ongoing_placement_exists" });
  }

  if (
    enrollment === null ||
    enrollment.status !== "enrolled" ||
    enrollment.term.status !== "active"
  ) {
    problems.push({ reason: "enrollment_required" });

    return problems;
  }

  const matched = posting.postingPrograms.find(
    (row) => row.programId === enrollment.programId
  );

  if (!posting.eligibleAllPrograms && matched === undefined) {
    problems.push({ reason: "posting_program_mismatch" });
  }

  const startYear =
    matched?.program.ojtStartYear ?? enrollment.program.ojtStartYear;

  if (enrollment.yearLevel < startYear) {
    problems.push({
      reason: "posting_year_level_too_low",
      requiredYearLevel: startYear,
    });
  }

  return problems;
};

export const eligibilityProblemReasonsFor = (input: {
  enrollment: EligibilityEnrollmentFacts | null;
  hasPlacement: boolean;
  posting: EligibilityPostingFacts;
}) => eligibilityProblemRecordsFor(input).map((problem) => problem.reason);

export const firstEligibilityProblemFor = (input: {
  enrollment: EligibilityEnrollmentFacts | null;
  hasPlacement: boolean;
  posting: EligibilityPostingFacts;
}) => eligibilityProblemRecordsFor(input)[0] ?? null;

export type OfferResponseProblem =
  | "offer_expired"
  | "offer_no_longer_open"
  | "application_no_longer_open";

const offerResponseProblem = (reason: OfferResponseProblem) => reason;

export const offerResponseConflictFor = (input: {
  applicationStatus: string;
  now: Date;
  offerExpiresAt: Date | null;
  offerStatus: string;
}) => {
  const expiredByTime =
    input.offerExpiresAt !== null &&
    input.now.getTime() >= input.offerExpiresAt.getTime();

  if (
    input.offerStatus === "expired" ||
    (input.offerStatus === "pending" && expiredByTime)
  ) {
    return offerResponseProblem("offer_expired");
  }

  if (input.offerStatus !== "pending") {
    return offerResponseProblem("offer_no_longer_open");
  }

  if (input.applicationStatus !== "offered") {
    return offerResponseProblem("application_no_longer_open");
  }

  return null;
};

export type OfferAcceptanceProblemReason =
  | OfferResponseProblem
  | "posting_archived"
  | "posting_not_open"
  | "company_suspended"
  | "company_unavailable"
  | "company_unverified"
  | "company_vacant"
  | "company_review_missing"
  | "company_review_open"
  | "company_review_rejected"
  | "company_review_returned"
  | "membership_inactive"
  | "representative_review_missing"
  | "representative_review_open"
  | "representative_review_rejected"
  | "representative_review_returned"
  | "evidence_restricted"
  | "posting_taken_down"
  | "ongoing_placement_exists"
  | "enrollment_required"
  | "posting_program_mismatch"
  | "posting_year_level_too_low"
  | "program_required_hours_missing";

export interface OfferAcceptanceProblem {
  reason: OfferAcceptanceProblemReason;
  requiredYearLevel?: number;
}

const acceptanceProblem = (
  reason: OfferAcceptanceProblemReason,
  requiredYearLevel?: number
) =>
  requiredYearLevel === undefined
    ? { reason }
    : ({ reason, requiredYearLevel } satisfies OfferAcceptanceProblem);

const postingAcceptanceProblemFor = (input: {
  now: Date;
  posting: PostingOpenFacts;
}) => {
  const { posting } = input;

  if (isPostingTakedownActive(posting.takedownStatus)) {
    return "posting_taken_down" satisfies OfferAcceptanceProblemReason;
  }

  if (posting.archivedAt !== null) {
    return "posting_archived" satisfies OfferAcceptanceProblemReason;
  }

  if (posting.status !== "published" && posting.status !== "closed") {
    return "posting_not_open" satisfies OfferAcceptanceProblemReason;
  }

  if (
    posting.company.suspendedAt !== null ||
    posting.company.status === "suspended"
  ) {
    return "company_suspended" satisfies OfferAcceptanceProblemReason;
  }

  if (companyVacancyActive(posting.company)) {
    return "company_vacant" satisfies OfferAcceptanceProblemReason;
  }

  if (posting.company.archivedAt !== null) {
    return "company_unavailable" satisfies OfferAcceptanceProblemReason;
  }

  if (posting.company.status !== "verified") {
    return "company_unverified" satisfies OfferAcceptanceProblemReason;
  }

  if (companyEvidenceRestrictedFor(posting.company, input.now)) {
    return "evidence_restricted" satisfies OfferAcceptanceProblemReason;
  }

  return null;
};

const recruitmentGateProblems = new Map<string, OfferAcceptanceProblemReason>([
  ["company_suspended", "company_suspended"],
  ["company_unavailable", "company_unavailable"],
  ["company_vacant", "company_vacant"],
  ["company_review_missing", "company_review_missing"],
  ["company_review_open", "company_review_open"],
  ["company_review_rejected", "company_review_rejected"],
  ["company_review_returned", "company_review_returned"],
  ["membership_inactive", "membership_inactive"],
  ["representative_vacant", "company_vacant"],
  ["representative_review_missing", "representative_review_missing"],
  ["representative_review_open", "representative_review_open"],
  ["representative_review_rejected", "representative_review_rejected"],
  ["representative_review_returned", "representative_review_returned"],
  ["evidence_restricted", "evidence_restricted"],
]);

const recruitmentGateProblemFor = (code: string) =>
  code === "allowed" ? null : (recruitmentGateProblems.get(code) ?? null);

export const offerAcceptanceProblemFor = (input: {
  applicationStatus: string;
  enrollment: EligibilityEnrollmentFacts | null;
  now: Date;
  offerExpiresAt: Date | null;
  offerStatus: string;
  ongoingPlacement: boolean;
  posting: PostingOpenFacts & EligibilityPostingFacts;
  recruitmentGate?: { readonly allowed: boolean; readonly code: string } | null;
}) => {
  const responseAttendance = offerResponseConflictFor(input);

  if (responseAttendance !== null) {
    return acceptanceProblem(responseAttendance);
  }

  const postingIssue = postingAcceptanceProblemFor({
    now: input.now,
    posting: input.posting,
  });

  if (postingIssue !== null) {
    return acceptanceProblem(postingIssue);
  }

  const gate = input.recruitmentGate;

  if (gate !== undefined && gate !== null && !gate.allowed) {
    const gateIssue = recruitmentGateProblemFor(gate.code);

    if (gateIssue !== null) {
      return acceptanceProblem(gateIssue);
    }
  }

  if (input.ongoingPlacement) {
    return acceptanceProblem("ongoing_placement_exists");
  }

  if (input.enrollment === null) {
    return acceptanceProblem("enrollment_required");
  }

  const eligibilityProblem = firstEligibilityProblemFor({
    enrollment: input.enrollment,
    hasPlacement: false,
    posting: input.posting,
  });

  if (eligibilityProblem !== null) {
    return acceptanceProblem(
      eligibilityProblem.reason,
      eligibilityProblem.requiredYearLevel
    );
  }

  const requiredHours = input.enrollment.program.requiredHoursDefault;

  if (
    requiredHours === undefined ||
    !Number.isInteger(requiredHours) ||
    requiredHours <= 0
  ) {
    return acceptanceProblem("program_required_hours_missing");
  }

  return null;
};

const companyBlockedReasonsFor = (
  company: CompanyAvailabilityFacts,
  now: Date
) => {
  const reasons: OfferAcceptanceProblemReason[] = [];

  if (company.suspendedAt !== null || company.status === "suspended") {
    reasons.push("company_suspended");
  } else if (company.status !== "verified") {
    reasons.push("company_unverified");
  }

  if (company.archivedAt !== null) {
    reasons.push("company_unavailable");
  }

  if (companyVacancyActive(company)) {
    reasons.push("company_vacant");
  }

  if (companyEvidenceRestrictedFor(company, now)) {
    reasons.push("evidence_restricted");
  }

  return reasons;
};

export const offerAcceptanceBlockedReasonsFor = (input: {
  applicationStatus: string;
  enrollment: EligibilityEnrollmentFacts | null;
  now: Date;
  offerExpiresAt: Date | null;
  offerStatus: string;
  ongoingPlacement: boolean;
  posting: PostingOpenFacts & EligibilityPostingFacts;
  recruitmentGate?: { readonly allowed: boolean; readonly code: string } | null;
}) => {
  const blockedReasons: OfferAcceptanceProblemReason[] = [];
  const { posting } = input;

  if (input.offerStatus !== "pending") {
    blockedReasons.push("offer_no_longer_open");
  }

  if (
    input.offerExpiresAt !== null &&
    input.now.getTime() >= input.offerExpiresAt.getTime()
  ) {
    blockedReasons.push("offer_expired");
  }

  if (input.applicationStatus !== "offered") {
    blockedReasons.push("application_no_longer_open");
  }

  if (isPostingTakedownActive(posting.takedownStatus)) {
    blockedReasons.push("posting_taken_down");
  }

  if (posting.archivedAt !== null) {
    blockedReasons.push("posting_archived");
  }

  if (posting.status !== "published" && posting.status !== "closed") {
    blockedReasons.push("posting_not_open");
  }

  blockedReasons.push(...companyBlockedReasonsFor(posting.company, input.now));

  if (
    input.recruitmentGate !== undefined &&
    input.recruitmentGate !== null &&
    !input.recruitmentGate.allowed
  ) {
    const gateProblem = recruitmentGateProblemFor(input.recruitmentGate.code);

    if (gateProblem !== null) {
      blockedReasons.push(gateProblem);
    }
  }

  if (input.ongoingPlacement) {
    blockedReasons.push("ongoing_placement_exists");
  }

  blockedReasons.push(
    ...eligibilityProblemReasonsFor({
      enrollment: input.enrollment,
      hasPlacement: input.ongoingPlacement,
      posting,
    })
  );

  const requiredHours = input.enrollment?.program.requiredHoursDefault;

  if (
    input.enrollment === null ||
    requiredHours === undefined ||
    !Number.isInteger(requiredHours) ||
    requiredHours <= 0
  ) {
    blockedReasons.push("program_required_hours_missing");
  }

  return [...new Set(blockedReasons)];
};

const withdrawableApplicationStatuses: readonly StudentApplicationStatus[] = [
  "submitted",
  "under_review",
  "shortlisted",
  "offered",
  "offer_declined",
  "expired",
];

export const canWithdrawApplicationStatus = (status: string) =>
  withdrawableApplicationStatuses.some((candidate) => candidate === status);

export type NextActorCode =
  | "employer_another_offer"
  | "employer_interview"
  | "employer_next_step"
  | "employer_review"
  | "employer_review_reschedule"
  | "no_further_action"
  | "school_prepare_clearance"
  | "student_confirm_interview"
  | "student_respond_offer";

const initialNextActorFor = (status: StudentApplicationStatus) => {
  if (status === "offered") {
    return "student_respond_offer";
  }

  if (status === "offer_accepted") {
    return "school_prepare_clearance";
  }

  if (status === "offer_declined" || status === "expired") {
    return "employer_another_offer";
  }

  if (status === "rejected" || status === "withdrawn" || status === "closed") {
    return "no_further_action";
  }

  return null;
};

export const nextActorFor = (input: {
  dbStatus: StudentApplicationStatus;
  interview: StudentInterviewSummary | null;
}) => {
  const initial = initialNextActorFor(input.dbStatus);

  if (initial !== null) {
    return initial;
  }

  const interview =
    input.interview !== null && input.interview.cancelled !== true
      ? input.interview
      : null;

  if (interview !== null && interview.pendingReschedule) {
    return "employer_review_reschedule";
  }

  if (
    interview !== null &&
    !interview.confirmed &&
    withdrawableApplicationStatuses.includes(input.dbStatus)
  ) {
    return "student_confirm_interview";
  }

  if (
    interview !== null &&
    interview.confirmed &&
    (input.dbStatus === "submitted" ||
      input.dbStatus === "under_review" ||
      input.dbStatus === "shortlisted")
  ) {
    return "employer_interview";
  }

  if (input.dbStatus === "shortlisted") {
    return "employer_next_step";
  }

  return "employer_review";
};

export type ReapplyDenialReason =
  | "company_unavailable"
  | "deadline_passed"
  | "evidence_restricted"
  | "enrollment_required"
  | "ongoing_placement_exists"
  | "posting_closed"
  | "posting_taken_down"
  | "posting_program_mismatch"
  | "posting_year_level_too_low"
  | "reapply_not_allowed";

export type ReapplyLabelCode = "apply_again" | "reapply";

export type ReapplyReasonCode =
  | ""
  | "application_already_open"
  | "reapply_allowed"
  | ReapplyDenialReason;

export type ReapplyEligibilityOutcome =
  | { kind: "not_applicable" }
  | { kind: "denied"; reason: ReapplyDenialReason }
  | { kind: "needs_availability" };

const reapplyDenied = (reason: ReapplyDenialReason) =>
  ({ kind: "denied", reason }) satisfies ReapplyEligibilityOutcome;

const reapplyNotApplicable = () =>
  ({ kind: "not_applicable" }) satisfies ReapplyEligibilityOutcome;

const reapplyNeedsAvailability = () =>
  ({ kind: "needs_availability" }) satisfies ReapplyEligibilityOutcome;

export const reapplyEligibilityOutcomeFor = (input: {
  enrollment: EligibilityEnrollmentFacts | null;
  now: Date;
  ongoingPlacement: boolean;
  posting: PostingOpenFacts &
    EligibilityPostingFacts & { allowReapply: boolean };
  recordStatus: string;
}) => {
  if (input.recordStatus !== "rejected" && input.recordStatus !== "withdrawn") {
    return reapplyNotApplicable();
  }

  const { posting } = input;

  const problem = postingIntakeProblem(posting, input.now);

  const reapplyReasons = {
    application_deadline_passed: "deadline_passed",
    company_suspended: "company_unavailable",
    company_unavailable: "company_unavailable",
    company_unverified: "company_unavailable",
    company_vacant: "company_unavailable",
    evidence_restricted: "evidence_restricted",
    posting_not_open: "posting_closed",
    posting_taken_down: "posting_taken_down",
  } as const;

  if (problem !== null) {
    return reapplyDenied(reapplyReasons[problem]);
  }

  if (!posting.allowReapply) {
    return reapplyDenied("reapply_not_allowed");
  }

  if (input.ongoingPlacement) {
    return reapplyDenied("ongoing_placement_exists");
  }

  const [firstProblem] = eligibilityProblemRecordsFor({
    enrollment: input.enrollment,
    hasPlacement: false,
    posting,
  });

  if (firstProblem !== undefined) {
    return reapplyDenied(firstProblem.reason);
  }

  return reapplyNeedsAvailability();
};

export const reapplyAvailabilityOutcomeFor = (input: {
  existingApplication: boolean;
  postingSlug: string;
}) => {
  if (input.existingApplication) {
    return {
      allowed: false,
      href: null,
      label: "reapply" satisfies ReapplyLabelCode,
      reason: "application_already_open" satisfies ReapplyReasonCode,
    };
  }

  return {
    allowed: true,
    href: `/student/postings/${input.postingSlug}/apply`,
    label: "apply_again" satisfies ReapplyLabelCode,
    reason: "reapply_allowed" satisfies ReapplyReasonCode,
  };
};

export const notApplicableReapplyStateFor = () => ({
  allowed: false,
  href: null,
  label: "reapply" satisfies ReapplyLabelCode,
  reason: "" satisfies ReapplyReasonCode,
});

type LibraryDocumentValidationReason =
  | "resume_document_missing"
  | "endorsement_document_missing"
  | "requirement_document_missing"
  | "document_not_owned";

type LibraryDocumentProblem =
  | { kind: "conflict"; reason: "file_not_ready_for_sharing" }
  | { kind: "validation"; reason: LibraryDocumentValidationReason };

const validationProblem = (reason: LibraryDocumentValidationReason) =>
  ({ kind: "validation", reason }) satisfies LibraryDocumentProblem;

const conflictProblem = (reason: "file_not_ready_for_sharing") =>
  ({ kind: "conflict", reason }) satisfies LibraryDocumentProblem;

export const libraryDocumentProblemFor = (input: {
  file: {
    infected: boolean;
    owned: boolean;
    profileResume: boolean;
    uploadType: string | null;
  } | null;
  type: "resume" | "endorsement_letter" | "other";
}) => {
  let missingReason: LibraryDocumentValidationReason =
    "requirement_document_missing";

  if (input.type === "resume") {
    missingReason = "resume_document_missing";
  } else if (input.type === "endorsement_letter") {
    missingReason = "endorsement_document_missing";
  }

  if (input.file === null) {
    return validationProblem(missingReason);
  }

  if (!input.file.owned) {
    return validationProblem("document_not_owned");
  }

  if (input.file.infected) {
    return conflictProblem("file_not_ready_for_sharing");
  }

  if (input.type === "resume") {
    if (!input.file.profileResume && input.file.uploadType !== "resume") {
      return validationProblem(missingReason);
    }

    return null;
  }

  if (input.file.uploadType !== input.type) {
    return validationProblem(missingReason);
  }

  return null;
};

type SendOfferProblem =
  | "application_offer_transition_invalid"
  | "application_offer_already_open";

const sendOfferProblem = (reason: SendOfferProblem) => reason;

export const sendOfferProblemFor = (input: {
  applicationStatus: Parameters<typeof canTransition>[0];
  hasOpenOffer: boolean;
}) => {
  if (input.hasOpenOffer) {
    return sendOfferProblem("application_offer_already_open");
  }

  if (!canTransition(input.applicationStatus, "offered")) {
    return sendOfferProblem("application_offer_transition_invalid");
  }

  return null;
};
