import { Context } from "effect";
import type { Effect } from "effect";

import type { AppError } from "../../../../shared/errors";
import type {
  RecruitmentDecision,
  RecruitmentReviewKind,
  RecruitmentSubmissionStatus,
} from "../../domain/recruitment-review";

/** One Review Request as a list row and as a decision result. */
export interface RecruitmentReviewRow {
  auditorId: string | null;
  auditorName: string | null;
  closedAt: string | null;
  companyId: string;
  companyName: string;
  /** The auditor on the request declared a conflict. */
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

export interface RecruitmentEvidenceView {
  readonly id: string;
  readonly fileName: string;
  readonly sizeBytes: number;
  readonly revision: number;
  readonly status: RecruitmentSubmissionStatus;
}

export interface AuditorReviewDetail {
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

/** The evidence facts that the gates read. No personal data leaves here. */
export interface RecruitmentClearance {
  companyReview: RecruitmentSubmissionStatus | null;
  companySuspended: boolean;
  /** The acting person holds an active membership for the company. */
  membershipActive: boolean;
  representativeReview: RecruitmentSubmissionStatus | null;
}

export interface SubmitEvidenceInput {
  actorId: string;
  actorRole: string;
  /** The legal identity at this revision. A contact edit does not change it. */
  companyName: string | null;
  companyId: string;
  documentIds: readonly string[];
  kind: RecruitmentReviewKind;
  /** The membership that the authority check covers. */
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
  auditorId: string;
  decision: RecruitmentDecision;
  decisionItem: string | null;
  /** The copy that the screen read. A newer copy refuses this decision. */
  expectedRevision: number;
  reason: string | null;
  requestId: string;
}

export interface RecruitmentReviewRepositoryShape {
  readonly assignRequest: (input: {
    actorId: string;
    actorRole: string;
    auditorId: string;
    requestId: string;
  }) => Effect.Effect<RecruitmentReviewRow, AppError>;
  readonly claimRequest: (input: {
    auditorId: string;
    requestId: string;
  }) => Effect.Effect<RecruitmentReviewRow, AppError>;
  readonly decideRequest: (
    input: DecideRequestInput
  ) => Effect.Effect<RecruitmentReviewRow, AppError>;
  readonly declareConflict: (input: {
    auditorId: string;
    requestId: string;
  }) => Effect.Effect<RecruitmentReviewRow, AppError>;
  readonly getRequest: (
    id: string
  ) => Effect.Effect<RecruitmentReviewRow | null, AppError>;
  readonly listRequests: (query: {
    actorRole: string;
    auditorId?: string | null;
    companyId?: string | null;
    openOnly: boolean;
  }) => Effect.Effect<RecruitmentReviewRow[], AppError>;
  readonly readAuditorDetail: (input: {
    auditorId: string;
    requestId: string;
  }) => Effect.Effect<AuditorReviewDetail | null, AppError>;
  readonly readAuditorEvidence: (input: {
    auditorId: string;
    documentId: string;
    requestId: string;
  }) => Effect.Effect<RecruitmentEvidenceDownload | null, AppError>;
  /**
   * The gate read for another module. It holds no names and no file data.
   * A missing representative check reads as `null`.
   */
  readonly readClearance: (input: {
    companyId: string;
    userId: string | null;
  }) => Effect.Effect<RecruitmentClearance, AppError>;
  readonly submitEvidence: (
    input: SubmitEvidenceInput
  ) => Effect.Effect<SubmitEvidenceResult, AppError>;
}

export class RecruitmentReviewRepository extends Context.Service<
  RecruitmentReviewRepository,
  RecruitmentReviewRepositoryShape
>()("catalyst-v2/verification/RecruitmentReviewRepository") {}
