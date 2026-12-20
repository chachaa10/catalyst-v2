import type { ApplicationError } from "@core/modules/applications/application/application-errors";
import type {
  ApplicationDetail,
  ApplicationRow,
  OfferAcceptanceConfirmation,
  OfferRow,
  StudentApplicationDetail,
  StudentApplicationListItem,
  StudentApplyContext,
  StudentDocumentLibrary,
  StudentOfferDetail,
  StudentOfferRow,
} from "@core/modules/applications/domain/application";
import type {
  ApplicationStatus,
  InterviewMode,
} from "@core/modules/applications/domain/application-policy";
import type { Actor } from "@core/shared/actor";
import type { TransactionService } from "@core/shared/transaction";
import { Context } from "effect";
import type { Effect } from "effect";

export interface ApplyInput {
  actorId: string;
  consent: boolean;
  coverNote?: string | null;
  endorsementDocumentId: string;
  postingId: string;
  resumeDocumentId: string;
  sharingAcknowledged?: boolean;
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

export interface ExpiredOfferRecord extends ExpiredOfferResult {
  recipientEmail: string;
  recipientUserId: string;
}

export interface OfferResponseValue {
  application: ApplicationRow;
  confirmation: OfferAcceptanceConfirmation | null;
  offer: OfferRow;
}

export interface ApplicationsRepositoryContract {
  readonly expireOffers: (input: {
    actorId: string;
    actorRole: string;
    now: Date;
  }) => Effect.Effect<
    ExpiredOfferRecord[],
    ApplicationError,
    TransactionService
  >;

  readonly addInterview: (input: {
    actor: Actor;
    interview: InterviewInput;
  }) => Effect.Effect<ApplicationDetail, ApplicationError>;

  readonly apply: (
    input: ApplyInput
  ) => Effect.Effect<ApplicationRow, ApplicationError>;
  readonly getApplication: (input: {
    actor: Actor;
    applicationId: string;
  }) => Effect.Effect<ApplicationDetail | null, ApplicationError>;
  readonly listApplications: (
    query: ApplicationsQuery
  ) => Effect.Effect<ApplicationRow[], ApplicationError>;
  readonly respondOffer: (input: {
    acknowledged?: boolean;
    actor: Actor;
    offerId: string;
    reason?: string | null;
    response: "accept" | "decline";
  }) => Effect.Effect<OfferResponseValue, ApplicationError>;

  readonly reviewApplication: (input: {
    actor: Actor;
    applicationId: string;
    note: string | null;
    status: ApplicationStatus;
  }) => Effect.Effect<ApplicationDetail, ApplicationError>;
  readonly sendOffer: (input: {
    actor: Actor;
    applicationId: string;
    responseDeadline: Date;
  }) => Effect.Effect<
    { application: ApplicationRow; offer: OfferRow },
    ApplicationError
  >;
  readonly withdrawApplication: (input: {
    actor: Actor;
    applicationId: string;
    reason: string | null;
  }) => Effect.Effect<ApplicationRow, ApplicationError>;
  readonly withdrawOffer: (input: {
    actor: Actor;
    offerId: string;
    reason: string;
  }) => Effect.Effect<
    { application: ApplicationRow; offer: OfferRow },
    ApplicationError
  >;

  readonly listStudentApplications: (input: {
    actor: Actor;
  }) => Effect.Effect<StudentApplicationListItem[], ApplicationError>;

  readonly getStudentPublicKey: (input: {
    actor: Actor;
  }) => Effect.Effect<string, ApplicationError>;

  readonly getStudentApplicationDetail: (input: {
    actor: Actor;
    applicationId: string;
  }) => Effect.Effect<StudentApplicationDetail, ApplicationError>;

  readonly getStudentApplyContext: (input: {
    actor: Actor;
    postingId: string;
  }) => Effect.Effect<StudentApplyContext, ApplicationError>;

  readonly listStudentDocuments: (input: {
    actor: Actor;
  }) => Effect.Effect<StudentDocumentLibrary, ApplicationError>;

  readonly recordStudentDocumentUpload: (input: {
    actor: Actor;
    fileName: string;
    mimeType: string;
    sizeBytes: number;
    storageKey: string;
    type: "endorsement_letter" | "resume";
  }) => Effect.Effect<
    { documentId: string; scanStatus: "pending" },
    ApplicationError
  >;

  readonly confirmInterview: (input: {
    actor: Actor;
    applicationId: string;
  }) => Effect.Effect<StudentApplicationDetail, ApplicationError>;

  readonly requestInterviewReschedule: (input: {
    actor: Actor;
    applicationId: string;
    reason: string;
  }) => Effect.Effect<StudentApplicationDetail, ApplicationError>;

  readonly listStudentOffers: (input: {
    actor: Actor;
  }) => Effect.Effect<StudentOfferRow[], ApplicationError>;

  readonly getStudentOfferDetail: (input: {
    actor: Actor;
    offerId: string;
  }) => Effect.Effect<StudentOfferDetail, ApplicationError>;

  readonly compareStudentOffers: (input: {
    actor: Actor;
    offerIds: string[];
  }) => Effect.Effect<StudentOfferRow[], ApplicationError>;

  readonly getStudentApplicationDocument: (input: {
    actor: Actor;
    applicationId: string;
    documentId: string;
  }) => Effect.Effect<
    { fileName: string; mimeType: string; storageKey: string },
    ApplicationError
  >;
}

export class ApplicationsRepository extends Context.Service<
  ApplicationsRepository,
  ApplicationsRepositoryContract
>()("catalyst-v2/applications/ApplicationsRepository") {}
