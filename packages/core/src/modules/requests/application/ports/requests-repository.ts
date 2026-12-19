import type { AppError } from "@core/shared/errors";
import type {
  ConcernDetail,
  CorrectionPrefill,
  NewRequestOptions,
  PlacementRequestNormalized,
  RequestDetailResolution,
  RequestKind,
  RequestListRow,
} from "@core/modules/requests/domain/requests";
import { Context } from "effect";
import type { Effect } from "effect";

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

export interface RequestsRepositoryContract {
  readonly createAccountCorrection: (
    input: CreateAccountCorrectionInput
  ) => Effect.Effect<CreateAccountCorrectionResult, AppError>;
  readonly createConcern: (
    input: CreateConcernInput
  ) => Effect.Effect<CreateConcernResult, AppError>;
  readonly createPlacementRequest: (
    input: CreatePlacementRequestInput
  ) => Effect.Effect<CreatePlacementRequestResult, AppError>;
  readonly listOwnRequests: (input: {
    actorId: string;
  }) => Effect.Effect<RequestListRow[], AppError>;
  readonly readConcernDetail: (input: {
    actorId: string;
    slug: string;
  }) => Effect.Effect<ConcernDetail | null, AppError>;
  readonly readCorrectionPrefill: (input: {
    actorId: string;
  }) => Effect.Effect<CorrectionPrefill | null, AppError>;
  readonly readDetail: (input: {
    actorId: string;
    slug: string;
  }) => Effect.Effect<RequestDetailResolution | null, AppError>;
  readonly readNewRequestOptions: (input: {
    actorId: string;
  }) => Effect.Effect<NewRequestOptions, AppError>;
  readonly readPlacementContext: (input: {
    actorId: string;
  }) => Effect.Effect<PlacementContextRecord | null, AppError>;
  readonly withdrawRequest: (input: {
    actorId: string;
    actorRole: string;
    slug: string;
  }) => Effect.Effect<WithdrawRepositoryResult, AppError>;
}

export class RequestsRepository extends Context.Service<
  RequestsRepository,
  RequestsRepositoryContract
>()("catalyst-v2/requests/RequestsRepository") {}
