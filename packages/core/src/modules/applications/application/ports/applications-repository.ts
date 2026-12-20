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

type RepositoryEffect<A, E = ApplicationError> = Effect.Effect<
  A,
  E,
  TransactionService
>;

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
  }) => RepositoryEffect<ExpiredOfferRecord[]>;

  readonly addInterview: (input: {
    actor: Actor;
    interview: InterviewInput;
  }) => RepositoryEffect<ApplicationDetail>;

  readonly apply: (input: ApplyInput) => RepositoryEffect<ApplicationRow>;
  readonly getApplication: (input: {
    actor: Actor;
    applicationId: string;
  }) => RepositoryEffect<ApplicationDetail | null>;
  readonly listApplications: (
    query: ApplicationsQuery
  ) => RepositoryEffect<ApplicationRow[]>;
  readonly respondOffer: (input: {
    acknowledged?: boolean;
    actor: Actor;
    offerId: string;
    reason?: string | null;
    response: "accept" | "decline";
  }) => RepositoryEffect<OfferResponseValue>;

  readonly reviewApplication: (input: {
    actor: Actor;
    applicationId: string;
    note: string | null;
    status: ApplicationStatus;
  }) => RepositoryEffect<ApplicationDetail>;
  readonly sendOffer: (input: {
    actor: Actor;
    applicationId: string;
    responseDeadline: Date;
  }) => RepositoryEffect<{ application: ApplicationRow; offer: OfferRow }>;
  readonly withdrawApplication: (input: {
    actor: Actor;
    applicationId: string;
    reason: string | null;
  }) => RepositoryEffect<ApplicationRow>;
  readonly withdrawOffer: (input: {
    actor: Actor;
    offerId: string;
    reason: string;
  }) => RepositoryEffect<{ application: ApplicationRow; offer: OfferRow }>;

  readonly listStudentApplications: (input: {
    actor: Actor;
  }) => RepositoryEffect<StudentApplicationListItem[]>;

  readonly getStudentPublicKey: (input: {
    actor: Actor;
  }) => RepositoryEffect<string>;

  readonly getStudentApplicationDetail: (input: {
    actor: Actor;
    applicationId: string;
  }) => RepositoryEffect<StudentApplicationDetail>;

  readonly getStudentApplyContext: (input: {
    actor: Actor;
    postingId: string;
  }) => RepositoryEffect<StudentApplyContext>;

  readonly listStudentDocuments: (input: {
    actor: Actor;
  }) => RepositoryEffect<StudentDocumentLibrary>;

  readonly recordStudentDocumentUpload: (input: {
    actor: Actor;
    fileName: string;
    mimeType: string;
    sizeBytes: number;
    storageKey: string;
    type: "endorsement_letter" | "resume";
  }) => RepositoryEffect<{ documentId: string; scanStatus: "pending" }>;

  readonly confirmInterview: (input: {
    actor: Actor;
    applicationId: string;
  }) => RepositoryEffect<StudentApplicationDetail>;

  readonly requestInterviewReschedule: (input: {
    actor: Actor;
    applicationId: string;
    reason: string;
  }) => RepositoryEffect<StudentApplicationDetail>;

  readonly listStudentOffers: (input: {
    actor: Actor;
  }) => RepositoryEffect<StudentOfferRow[]>;

  readonly getStudentOfferDetail: (input: {
    actor: Actor;
    offerId: string;
  }) => RepositoryEffect<StudentOfferDetail>;

  readonly compareStudentOffers: (input: {
    actor: Actor;
    offerIds: string[];
  }) => RepositoryEffect<StudentOfferRow[]>;

  readonly getStudentApplicationDocument: (input: {
    actor: Actor;
    applicationId: string;
    documentId: string;
  }) => RepositoryEffect<{
    fileName: string;
    mimeType: string;
    storageKey: string;
  }>;
}

export class ApplicationsRepository extends Context.Service<
  ApplicationsRepository,
  ApplicationsRepositoryContract
>()("catalyst-v2/applications/ApplicationsRepository") {}
