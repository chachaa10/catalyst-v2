import { Context } from "effect";
import type { Effect } from "effect";

import type { Actor } from "../../../../shared/actor";
import type { AppError } from "../../../../shared/errors";
import type {
  ApplicationDetail,
  ApplicationRow,
  OfferRow,
} from "../../domain/application";
import type {
  ApplicationStatus,
  InterviewMode,
} from "../../domain/application-policy";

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

/** One offer that the sweep expired, with the application that moved. */
export interface ExpiredOfferResult {
  applicationId: string;
  applicationStatus: ApplicationStatus;
  offerId: string;
  responseDeadline: string;
}

export interface ApplicationsRepositoryShape {
  /**
   * Expire each open offer whose deadline passed.
   * One transaction writes the offer state, the application state, and one
   * audit row for each offer.
   */
  readonly expireOffers: (input: {
    actorId: string;
    actorRole: string;
    now: Date;
  }) => Effect.Effect<ExpiredOfferResult[], AppError>;
  /** The employer sends the first useful response. */
  readonly addInterview: (input: {
    actor: Actor;
    interview: InterviewInput;
  }) => Effect.Effect<ApplicationDetail, AppError>;
  /**
   * Write the application and record the consent.
   * The adapter checks eligibility, the posting gate, the duplicate rule, and
   * the two files in one transaction.
   */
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
  /** The employer moves an application through the review states. */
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
  ApplicationsRepositoryShape
>()("catalyst-v2/applications/ApplicationsRepository") {}
