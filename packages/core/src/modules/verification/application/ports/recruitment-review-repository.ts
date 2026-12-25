import type { AuditOutcome } from "@core/modules/verification/application/audit-outcome";
import type { VerificationError } from "@core/modules/verification/application/verification-errors";
import type {
  RecruitmentDecision,
  RecruitmentReviewKind,
  RecruitmentSubmissionStatus,
} from "@core/modules/verification/domain/recruitment-review";
import { Context } from "effect";
import type { Effect } from "effect";

export interface RecruitmentReviewRow {
  company_managerId: string | null;
  company_managerName: string | null;
  closedAt: string | null;
  companyId: string;
  companyName: string;

  conflicted: boolean;
  createdAt: string;
  decisionReason: string | null;
  id: string;
  kind: RecruitmentReviewKind;
  latestRevision: number | null;
  latestStatus: RecruitmentSubmissionStatus | null;
  membershipId: string | null;
  registrationNumber: string | null;
  submittedAt: string | null;
}

interface RecruitmentEvidenceView {
  readonly id: string;
  readonly fileName: string;
  readonly sizeBytes: number;
  readonly revision: number;
  readonly status: RecruitmentSubmissionStatus;
}

export interface CompanyManagerReviewDetail {
  readonly row: RecruitmentReviewRow;
  readonly legalName: string;
  readonly representativeName: string | null;
  readonly representativeEmail: string | null;
  readonly evidence: RecruitmentEvidenceView[];
  readonly history: {
    action: "submitted" | "approved" | "returned" | "rejected";
    actorName: string | null;
    at: string;
    id: string;
    reason: string | null;
  }[];
}

export interface RecruitmentEvidenceDownload {
  readonly fileName: string;
  readonly contentType: string;
  readonly storageKey: string;
}

export interface RecruitmentClearance {
  companyReview: RecruitmentSubmissionStatus | null;
  companySuspended: boolean;
  companyVacant: boolean;
  evidenceRestricted: boolean;
  membershipActive: boolean;
  representativeReview: RecruitmentSubmissionStatus | null;
}

export interface SubmitEvidenceInput {
  actorId: string;
  actorRole: string;

  companyName: string | null;
  companyId: string;
  documentIds: readonly string[];
  kind: RecruitmentReviewKind;

  membershipId: string | null;
  registrationNumber: string | null;
}

export interface SubmitEvidenceResult {
  requestId: string;
  revision: number;
  status: RecruitmentSubmissionStatus;
  submissionId: string;
}

export interface DecideRequestInput {
  actorId: string;
  actorRole: string;
  company_managerId: string;
  decision: RecruitmentDecision;
  decisionItem: string | null;

  expectedRevision: number;
  reason: string | null;
  requestId: string;
}

export interface RecruitmentReviewRepositoryContract {
  readonly assignRequest: (input: {
    actorId: string;
    actorRole: string;
    company_managerId: string;
    requestId: string;
  }) => Effect.Effect<AuditOutcome<RecruitmentReviewRow>, VerificationError>;
  readonly claimRequest: (input: {
    company_managerId: string;
    requestId: string;
  }) => Effect.Effect<AuditOutcome<RecruitmentReviewRow>, VerificationError>;
  readonly decideRequest: (
    input: DecideRequestInput
  ) => Effect.Effect<AuditOutcome<RecruitmentReviewRow>, VerificationError>;
  readonly declareConflict: (input: {
    company_managerId: string;
    requestId: string;
  }) => Effect.Effect<AuditOutcome<RecruitmentReviewRow>, VerificationError>;
  readonly getRequest: (
    id: string
  ) => Effect.Effect<RecruitmentReviewRow | null, VerificationError>;
  readonly listRequests: (query: {
    actorRole: string;
    company_managerId?: string | null;
    companyId?: string | null;
    openOnly: boolean;
  }) => Effect.Effect<RecruitmentReviewRow[], VerificationError>;
  readonly readCompanyManagerDetail: (input: {
    company_managerId: string;
    requestId: string;
  }) => Effect.Effect<CompanyManagerReviewDetail | null, VerificationError>;
  readonly readCompanyManagerEvidence: (input: {
    company_managerId: string;
    documentId: string;
    requestId: string;
  }) => Effect.Effect<
    AuditOutcome<RecruitmentEvidenceDownload | null>,
    VerificationError
  >;

  readonly readClearance: (input: {
    companyId: string;
    today: Date;
    userId: string | null;
  }) => Effect.Effect<RecruitmentClearance, VerificationError>;
  readonly submitEvidence: (
    input: SubmitEvidenceInput
  ) => Effect.Effect<AuditOutcome<SubmitEvidenceResult>, VerificationError>;
}

export class RecruitmentReviewRepository extends Context.Service<
  RecruitmentReviewRepository,
  RecruitmentReviewRepositoryContract
>()("catalyst-v2/verification/RecruitmentReviewRepository") {}
