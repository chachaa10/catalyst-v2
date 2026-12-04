import type {
  ApplicationDetail,
  ApplicationRow,
  OfferRow,
} from "@core/modules/applications/domain/application";
import type {
  ApplicationStatus,
  InterviewMode,
} from "@core/modules/applications/domain/application-policy";
import type { Actor } from "@core/shared/actor";
import type { AppError } from "@core/shared/errors";
import { Context } from "effect";
import type { Effect } from "effect";

export interface ApplyInput {
  actorId: string;
  consent: boolean;
  endorsementDocumentId: string;
  postingId: string;
  resumeDocumentId: string;
}

export interface InterviewInput {
  applicationId: string;
  mode: InterviewMode;
  notes: string | null;
  scheduledAt: Date;
}

export interface ApplicationsQuery {
  actor: Actor;
  search: string;
  status?: ApplicationStatus;
}

export interface ExpiredOfferResult {
  applicationId: string;
  applicationStatus: ApplicationStatus;
  offerId: string;
  responseDeadline: string;
}

export interface ApplicationsRepositoryContract {
  readonly expireOffers: (input: {
    actorId: string;
    actorRole: string;
    now: Date;
  }) => Effect.Effect<ExpiredOfferResult[], AppError>;

  readonly addInterview: (input: {
    actor: Actor;
    interview: InterviewInput;
  }) => Effect.Effect<ApplicationDetail, AppError>;

  readonly apply: (
    input: ApplyInput
  ) => Effect.Effect<ApplicationRow, AppError>;
  readonly getApplication: (input: {
    actor: Actor;
    applicationId: string;
  }) => Effect.Effect<ApplicationDetail | null, AppError>;
  readonly listApplications: (
    query: ApplicationsQuery
  ) => Effect.Effect<ApplicationRow[], AppError>;
  readonly respondOffer: (input: {
    actor: Actor;
    offerId: string;
    response: "accept" | "decline";
  }) => Effect.Effect<
    { application: ApplicationRow; offer: OfferRow },
    AppError
  >;

  readonly reviewApplication: (input: {
    actor: Actor;
    applicationId: string;
    note: string | null;
    status: ApplicationStatus;
  }) => Effect.Effect<ApplicationDetail, AppError>;
  readonly sendOffer: (input: {
    actor: Actor;
    applicationId: string;
    responseDeadline: Date;
  }) => Effect.Effect<
    { application: ApplicationRow; offer: OfferRow },
    AppError
  >;
  readonly withdrawApplication: (input: {
    actor: Actor;
    applicationId: string;
    reason: string | null;
  }) => Effect.Effect<ApplicationRow, AppError>;
  readonly withdrawOffer: (input: {
    actor: Actor;
    offerId: string;
    reason: string;
  }) => Effect.Effect<
    { application: ApplicationRow; offer: OfferRow },
    AppError
  >;
}

export class ApplicationsRepository extends Context.Service<
  ApplicationsRepository,
  ApplicationsRepositoryContract
>()("catalyst-v2/applications/ApplicationsRepository") {}
