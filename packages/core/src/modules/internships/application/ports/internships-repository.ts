import type { InternshipError } from "@core/modules/internships/application/internship-errors";
import type {
  BookmarkRecord,
  CompanyPublicInfo,
  DiscoveryPostingRecord,
  DiscoveryProfile,
  SavedSearchRecord,
} from "@core/modules/internships/domain/discovery";
import type {
  PostingDetail,
  PostingInput,
  PostingRow,
} from "@core/modules/internships/domain/posting";
import type {
  PostingFacts,
  PostingStatus,
} from "@core/modules/internships/domain/posting-policy";
import type { TransactionService } from "@core/shared/transaction";
import { Context } from "effect";
import type { Effect } from "effect";

export interface PostingWriteInput {
  actorId: string;
  actorRole: string;
  companyId: string;
  input: PostingInput;
  programId: string;
}

export interface ProgramOption {
  code: string;
  id: string;
  name: string;
}

export interface PostingsQuery {
  companyId?: string | null;

  scope?: "all" | "mine";
  userId: string;
  role: string;
  search: string;
  status?: PostingStatus;
}

export interface InternshipsRepositoryContract {
  readonly closePosting: (input: {
    actorId: string;
    actorRole: string;
    companyId: string;
    postingId: string;
    reason: string;
  }) => Effect.Effect<PostingDetail, InternshipError, TransactionService>;
  readonly createPosting: (
    input: PostingWriteInput
  ) => Effect.Effect<PostingDetail, InternshipError, TransactionService>;

  readonly getPostingFacts: (
    id: string
  ) => Effect.Effect<PostingFacts | null, InternshipError, TransactionService>;
  readonly getPosting: (
    id: string
  ) => Effect.Effect<PostingDetail | null, InternshipError, TransactionService>;

  readonly listProgramOptions: Effect.Effect<
    ProgramOption[],
    InternshipError,
    TransactionService
  >;
  readonly listPostings: (
    query: PostingsQuery
  ) => Effect.Effect<PostingRow[], InternshipError, TransactionService>;
  readonly readDiscoveryProfile: (input: {
    now: Date;
    userId: string;
  }) => Effect.Effect<DiscoveryProfile, InternshipError, TransactionService>;
  readonly listDiscoveryPostings: (input: {
    now: Date;
  }) => Effect.Effect<
    DiscoveryPostingRecord[],
    InternshipError,
    TransactionService
  >;
  readonly listDiscoveryPrograms: Effect.Effect<
    { label: string; slug: string }[],
    InternshipError,
    TransactionService
  >;
  readonly listPublicCompanies: Effect.Effect<
    CompanyPublicInfo[],
    InternshipError,
    TransactionService
  >;
  readonly getPublicCompany: (
    companyId: string
  ) => Effect.Effect<
    CompanyPublicInfo | null,
    InternshipError,
    TransactionService
  >;
  readonly listBookmarkRecords: (input: {
    now: Date;
    userId: string;
  }) => Effect.Effect<BookmarkRecord[], InternshipError, TransactionService>;
  readonly addBookmark: (input: {
    postingId: string;
    studentId: string;
  }) => Effect.Effect<void, InternshipError, TransactionService>;
  readonly removeBookmark: (input: {
    postingId: string;
    studentId: string;
  }) => Effect.Effect<boolean, InternshipError, TransactionService>;
  readonly listSavedSearches: (input: {
    studentId: string;
  }) => Effect.Effect<SavedSearchRecord[], InternshipError, TransactionService>;
  readonly createSavedSearch: (input: {
    filters: unknown;
    name: string;
    studentId: string;
  }) => Effect.Effect<SavedSearchRecord, InternshipError, TransactionService>;
  readonly updateSavedSearch: (input: {
    filters: unknown;
    key: string;
    name: string;
    studentId: string;
  }) => Effect.Effect<SavedSearchRecord, InternshipError, TransactionService>;
  readonly deleteSavedSearch: (input: {
    key: string;
    studentId: string;
  }) => Effect.Effect<boolean, InternshipError, TransactionService>;
  readonly publishPosting: (input: {
    actorId: string;
    actorRole: string;
    companyId: string;
    postingId: string;
  }) => Effect.Effect<PostingDetail, InternshipError, TransactionService>;
  readonly reopenPosting: (input: {
    actorId: string;
    actorRole: string;
    companyId: string;
    postingId: string;
  }) => Effect.Effect<PostingDetail, InternshipError, TransactionService>;
  readonly updatePosting: (
    input: PostingWriteInput & { postingId: string }
  ) => Effect.Effect<PostingDetail, InternshipError, TransactionService>;
}

export class InternshipsRepository extends Context.Service<
  InternshipsRepository,
  InternshipsRepositoryContract
>()("catalyst-v2/internships/InternshipsRepository") {}
