import type { AuditInput } from "@core/modules/audit/audit.public";
import type { RequestError } from "@core/modules/requests/application/request-errors";
import type {
  AccountCorrectionChange,
  ConcernDetail,
  CorrectionPrefill,
  NewRequestOptions,
  PlacementRequestNormalized,
  RequestDetailResolution,
  RequestKind,
  RequestListRow,
} from "@core/modules/requests/domain/requests";
import type { CorrectionEmailVerification } from "@core/modules/students/students.public";
import { Context } from "effect";
import type { Effect } from "effect";

export interface AuditOutcome<T> {
  readonly auditEvents: readonly AuditInput[];
  readonly value: T;
}

export interface PlacementContextRecord {
  readonly placementId: string;
  readonly status: string;
}

export interface CreatePlacementRequestInput {
  readonly actorId: string;
  readonly actorRole: string;
  readonly draft: PlacementRequestNormalized;
  readonly now: Date;
  readonly placementId: string;
}

export interface CreatePlacementRequestResult {
  readonly adviserName: string | null;
  readonly companyName: string;
  readonly slug: string;
  readonly typeLabel: string;
}

export interface CreateAccountCorrectionInput {
  readonly actorId: string;
  readonly actorRole: string;
  readonly now: Date;
  readonly previousValues: Record<string, string>;
  readonly proposedChanges: Record<string, string>;
  readonly reason: string;
}

export interface CreateAccountCorrectionResult {
  readonly slug: string;
}

export interface CreateConcernInput {
  readonly actorId: string;
  readonly actorRole: string;
  readonly companyId: string;
  readonly details: string;
  readonly subject: string;
}

export interface CreateConcernResult {
  readonly companyName: string;
  readonly slug: string;
  readonly subject: string;
}

export type WithdrawRepositoryResult =
  | {
      readonly kind: "not_found";
    }
  | {
      readonly kind: "not_withdrawable";
      readonly requestKind: RequestKind;
      readonly status: string;
    }
  | {
      readonly kind: "withdrawn";
      readonly requestKind: "account_correction" | "placement_change";
      readonly slug: string;
      readonly subjectLabel: string;
    };

export type CorrectionDecision = "approved" | "rejected" | "under_review";

export interface ReviewCorrectionInput {
  actorId: string;
  role: "admin" | "auditor";
  decision: CorrectionDecision;
  now: Date;
  slug: string;
  reason: string;
}

export type ReviewResult =
  | CorrectionDecision
  | "verification_required"
  | "unavailable";

export interface ReviewOutcome {
  readonly noticeEmail: string | null;
  readonly result: ReviewResult;
  readonly verification: CorrectionEmailVerification | null;
}

export interface VerifyCorrectionEmailInput {
  readonly now: Date;
  readonly token: string;
}

export interface RequestsRepositoryContract {
  readonly reviewAccountCorrection: (
    input: ReviewCorrectionInput
  ) => Effect.Effect<AuditOutcome<ReviewOutcome>, RequestError>;
  readonly verifyCorrectionEmail: (
    input: VerifyCorrectionEmailInput
  ) => Effect.Effect<AuditOutcome<boolean>, RequestError>;
  readonly createAccountCorrection: (
    input: CreateAccountCorrectionInput
  ) => Effect.Effect<AuditOutcome<CreateAccountCorrectionResult>, RequestError>;
  readonly createConcern: (
    input: CreateConcernInput
  ) => Effect.Effect<AuditOutcome<CreateConcernResult>, RequestError>;
  readonly createPlacementRequest: (
    input: CreatePlacementRequestInput
  ) => Effect.Effect<AuditOutcome<CreatePlacementRequestResult>, RequestError>;
  readonly listAssignedCorrections: (input: {
    actorId: string;
    role: "admin" | "auditor";
  }) => Effect.Effect<
    {
      slug: string;
      name: string;
      reason: string;
      createdAt: string;
      changes: AccountCorrectionChange[];
    }[],
    RequestError
  >;
  readonly listOwnRequests: (input: {
    actorId: string;
  }) => Effect.Effect<RequestListRow[], RequestError>;
  readonly readConcernDetail: (input: {
    actorId: string;
    slug: string;
  }) => Effect.Effect<ConcernDetail | null, RequestError>;
  readonly readCorrectionPrefill: (input: {
    actorId: string;
  }) => Effect.Effect<CorrectionPrefill | null, RequestError>;
  readonly readDetail: (input: {
    actorId: string;
    slug: string;
  }) => Effect.Effect<RequestDetailResolution | null, RequestError>;
  readonly readNewRequestOptions: (input: {
    actorId: string;
  }) => Effect.Effect<NewRequestOptions, RequestError>;
  readonly readPlacementContext: (input: {
    actorId: string;
  }) => Effect.Effect<PlacementContextRecord | null, RequestError>;
  readonly withdrawRequest: (input: {
    actorId: string;
    actorRole: string;
    slug: string;
  }) => Effect.Effect<AuditOutcome<WithdrawRepositoryResult>, RequestError>;
}

export class RequestsRepository extends Context.Service<
  RequestsRepository,
  RequestsRepositoryContract
>()("catalyst-v2/requests/RequestsRepository") {}
