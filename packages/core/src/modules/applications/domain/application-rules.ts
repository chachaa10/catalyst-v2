import type {
  StudentApplicationStatus,
  StudentInterviewSummary,
  StudentReapplyState,
} from "./application";
import { canTransition } from "./application-policy";

type FactId = bigint | string;

export const philippineDeadlineEndMs = (deadline: Date) =>
  deadline.getTime() + 86_400_000 - 8 * 3_600_000 - 1;

export interface CompanyAvailabilityFacts {
  archivedAt: Date | null;
  status: string;
  suspendedAt: Date | null;
}

export interface PostingOpenFacts {
  archivedAt: Date | null;
  company: CompanyAvailabilityFacts;
  deadline: Date;
  status: string;
}

export type PostingOpenProblem =
  | "company_unavailable"
  | "company_suspended"
  | "company_unverified"
  | "posting_not_open"
  | "application_deadline_passed";

const postingProblem = (reason: PostingOpenProblem) => reason;

export const postingOpenProblemFor = (input: {
  now: Date;
  posting: PostingOpenFacts;
}) => {
  const { posting } = input;
  const { company } = posting;

  if (company.archivedAt !== null) {
    return postingProblem("company_unavailable");
  }

  if (company.suspendedAt !== null || company.status === "suspended") {
    return postingProblem("company_suspended");
  }

  if (company.status !== "verified") {
    return postingProblem("company_unverified");
  }

  if (posting.archivedAt !== null || posting.status !== "published") {
    return postingProblem("posting_not_open");
  }

  if (philippineDeadlineEndMs(posting.deadline) < input.now.getTime()) {
    return postingProblem("application_deadline_passed");
  }

  return null;
};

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
  message: string;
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
    problems.push({
      message: "You already hold an ongoing placement.",
      reason: "ongoing_placement_exists",
    });
  }

  if (
    enrollment === null ||
    enrollment.status !== "enrolled" ||
    enrollment.term.status !== "active"
  ) {
    problems.push({
      message: "You must be enrolled in the active term.",
      reason: "enrollment_required",
    });

    return problems;
  }

  const matched = posting.postingPrograms.find(
    (row) => row.programId === enrollment.programId
  );

  if (!posting.eligibleAllPrograms && matched === undefined) {
    problems.push({
      message: "This posting is for another program.",
      reason: "posting_program_mismatch",
    });
  }

  const startYear =
    matched?.program.ojtStartYear ?? enrollment.program.ojtStartYear;

  if (enrollment.yearLevel < startYear) {
    problems.push({
      message: `This posting needs year level ${startYear} or higher.`,
      reason: "posting_year_level_too_low",
      requiredYearLevel: startYear,
    });
  }

  return problems;
};

export const eligibilityProblemsForEnrollment = (input: {
  enrollment: EligibilityEnrollmentFacts | null;
  hasPlacement: boolean;
  posting: EligibilityPostingFacts;
}) => eligibilityProblemRecordsFor(input).map((problem) => problem.message);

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
    input.offerExpiresAt.getTime() <= input.now.getTime();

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
  | "ongoing_placement_exists"
  | "posting_no_free_slot"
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

export const offerAcceptanceProblemFor = (input: {
  applicationStatus: string;
  enrollment: EligibilityEnrollmentFacts | null;
  freeSlots: number;
  now: Date;
  offerExpiresAt: Date | null;
  offerStatus: string;
  ongoingPlacement: boolean;
  posting: PostingOpenFacts & EligibilityPostingFacts;
}) => {
  const responseAttendance = offerResponseConflictFor(input);

  if (responseAttendance !== null) {
    return acceptanceProblem(responseAttendance);
  }

  const { posting } = input;

  if (posting.archivedAt !== null) {
    return acceptanceProblem("posting_archived");
  }

  if (posting.status !== "published" && posting.status !== "closed") {
    return acceptanceProblem("posting_not_open");
  }

  if (
    posting.company.suspendedAt !== null ||
    posting.company.status === "suspended"
  ) {
    return acceptanceProblem("company_suspended");
  }

  if (posting.company.archivedAt !== null) {
    return acceptanceProblem("company_unavailable");
  }

  if (posting.company.status !== "verified") {
    return acceptanceProblem("company_unverified");
  }

  if (input.ongoingPlacement) {
    return acceptanceProblem("ongoing_placement_exists");
  }

  if (input.freeSlots < 1) {
    return acceptanceProblem("posting_no_free_slot");
  }

  if (input.enrollment === null) {
    return acceptanceProblem("enrollment_required");
  }

  const eligibilityProblem = firstEligibilityProblemFor({
    enrollment: input.enrollment,
    hasPlacement: false,
    posting,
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

export const offerAcceptanceBlockedReasonsFor = (input: {
  applicationStatus: string;
  enrollment: EligibilityEnrollmentFacts | null;
  freeSlots: number;
  now: Date;
  offerExpiresAt: Date | null;
  offerStatus: string;
  ongoingPlacement: boolean;
  posting: PostingOpenFacts & EligibilityPostingFacts;
}) => {
  const blockedReasons: string[] = [];
  const { posting } = input;

  if (input.offerStatus !== "pending") {
    blockedReasons.push("The offer is not open.");
  }

  if (
    input.offerExpiresAt !== null &&
    input.offerExpiresAt.getTime() <= input.now.getTime()
  ) {
    blockedReasons.push("The offer expired.");
  }

  if (input.applicationStatus !== "offered") {
    blockedReasons.push("The application is no longer open.");
  }

  if (posting.archivedAt !== null) {
    blockedReasons.push("The posting is no longer open.");
  }

  if (posting.status !== "published" && posting.status !== "closed") {
    blockedReasons.push("The posting is not open.");
  }

  if (
    posting.company.suspendedAt !== null ||
    posting.company.status === "suspended"
  ) {
    blockedReasons.push("The school suspended recruitment for this company.");
  } else if (posting.company.status !== "verified") {
    blockedReasons.push("The company is not verified for recruitment.");
  }

  if (posting.company.archivedAt !== null) {
    blockedReasons.push("The company is no longer available.");
  }

  if (input.freeSlots < 1) {
    blockedReasons.push("The posting holds no free slot.");
  }

  if (input.ongoingPlacement) {
    blockedReasons.push("You already hold an ongoing placement.");
  }

  blockedReasons.push(
    ...eligibilityProblemsForEnrollment({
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
    blockedReasons.push("The program has no required hours target.");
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

const initialNextActorFor = (status: StudentApplicationStatus) => {
  if (status === "offered") {
    return "You — respond to the offer";
  }

  if (status === "offer_accepted") {
    return "School — prepare clearance";
  }

  if (status === "offer_declined" || status === "expired") {
    return "Employer — another offer may follow";
  }

  if (status === "rejected" || status === "withdrawn" || status === "closed") {
    return "No further action";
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

  if (input.interview !== null && input.interview.pendingReschedule) {
    return "Employer — review the reschedule request";
  }

  if (
    input.interview !== null &&
    !input.interview.confirmed &&
    withdrawableApplicationStatuses.includes(input.dbStatus)
  ) {
    return "You — confirm interview attendance";
  }

  if (
    input.interview !== null &&
    input.interview.confirmed &&
    (input.dbStatus === "submitted" ||
      input.dbStatus === "under_review" ||
      input.dbStatus === "shortlisted")
  ) {
    return "Employer — interview";
  }

  if (input.dbStatus === "shortlisted") {
    return "Employer — next step";
  }

  return "Employer — review";
};

export type ReapplyEligibilityOutcome =
  | { kind: "not_applicable" }
  | { kind: "denied"; reason: string }
  | { kind: "needs_availability" };

const reapplyDenied = (reason: string) =>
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

  if (posting.archivedAt !== null || posting.status !== "published") {
    return reapplyDenied("The posting is closed.");
  }

  if (
    posting.company.status !== "verified" ||
    posting.company.archivedAt !== null ||
    posting.company.suspendedAt !== null
  ) {
    return reapplyDenied("The company cannot accept applications right now.");
  }

  if (philippineDeadlineEndMs(posting.deadline) < input.now.getTime()) {
    return reapplyDenied("The application deadline passed.");
  }

  if (!posting.allowReapply) {
    return reapplyDenied(
      "This employer does not accept reapplication after a rejected or withdrawn attempt."
    );
  }

  if (input.ongoingPlacement) {
    return reapplyDenied("You already hold an ongoing placement.");
  }

  const [firstProblem] = eligibilityProblemsForEnrollment({
    enrollment: input.enrollment,
    hasPlacement: false,
    posting,
  });

  if (firstProblem !== undefined) {
    return reapplyDenied(firstProblem);
  }

  return reapplyNeedsAvailability();
};

export const reapplyAvailabilityOutcomeFor = (input: {
  existingApplication: boolean;
  freeSlots: number;
  postingSlug: string;
}) => {
  if (input.existingApplication) {
    return {
      allowed: false,
      href: null,
      label: "Reapply",
      reason: "You already have an ongoing application for this posting.",
    } satisfies StudentReapplyState;
  }

  if (input.freeSlots < 1) {
    return {
      allowed: false,
      href: null,
      label: "Reapply",
      reason: "The posting holds no free slot.",
    } satisfies StudentReapplyState;
  }

  return {
    allowed: true,
    href: `/student/postings/${input.postingSlug}/apply`,
    label: "Apply again",
    reason: "You may submit a new application for this posting.",
  } satisfies StudentReapplyState;
};

export const notApplicableReapplyStateFor = () =>
  ({
    allowed: false,
    href: null,
    label: "Reapply",
    reason: "",
  }) satisfies StudentReapplyState;

type LibraryDocumentValidationReason =
  | "resume_document_missing"
  | "endorsement_document_missing"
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
  type: "resume" | "endorsement_letter";
}) => {
  const missingReason =
    input.type === "resume"
      ? "resume_document_missing"
      : "endorsement_document_missing";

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

  if (input.file.uploadType !== "endorsement_letter") {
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
  if (!canTransition(input.applicationStatus, "offered")) {
    return sendOfferProblem("application_offer_transition_invalid");
  }

  if (input.hasOpenOffer) {
    return sendOfferProblem("application_offer_already_open");
  }

  return null;
};
