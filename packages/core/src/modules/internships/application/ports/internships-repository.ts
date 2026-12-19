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
import type { AppError } from "@core/shared/errors";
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
  }) => Effect.Effect<PostingDetail, AppError>;
  readonly createPosting: (
    input: PostingWriteInput
  ) => Effect.Effect<PostingDetail, AppError>;

  readonly getPostingFacts: (
    id: string
  ) => Effect.Effect<PostingFacts | null, AppError>;
  readonly getPosting: (
    id: string
  ) => Effect.Effect<PostingDetail | null, AppError>;

  readonly listProgramOptions: Effect.Effect<ProgramOption[], AppError>;
  readonly listPostings: (
    query: PostingsQuery
  ) => Effect.Effect<PostingRow[], AppError>;
  readonly readDiscoveryProfile: (input: {
    now: Date;
    userId: string;
  }) => Effect.Effect<DiscoveryProfile, AppError>;
  readonly listDiscoveryPostings: (input: {
    now: Date;
  }) => Effect.Effect<DiscoveryPostingRecord[], AppError>;
  readonly listDiscoveryPrograms: Effect.Effect<
    { label: string; slug: string }[],
    AppError
  >;
  readonly listPublicCompanies: Effect.Effect<CompanyPublicInfo[], AppError>;
  readonly getPublicCompany: (
    companyId: string
  ) => Effect.Effect<CompanyPublicInfo | null, AppError>;
  readonly listBookmarkRecords: (input: {
    now: Date;
    userId: string;
  }) => Effect.Effect<BookmarkRecord[], AppError>;
  readonly addBookmark: (input: {
    postingId: string;
    studentId: string;
  }) => Effect.Effect<void, AppError>;
  readonly removeBookmark: (input: {
    postingId: string;
    studentId: string;
  }) => Effect.Effect<boolean, AppError>;
  readonly listSavedSearches: (input: {
    studentId: string;
  }) => Effect.Effect<SavedSearchRecord[], AppError>;
  readonly createSavedSearch: (input: {
    filters: unknown;
    name: string;
    studentId: string;
  }) => Effect.Effect<SavedSearchRecord, AppError>;
  readonly updateSavedSearch: (input: {
    filters: unknown;
    key: string;
    name: string;
    studentId: string;
  }) => Effect.Effect<SavedSearchRecord, AppError>;
  readonly deleteSavedSearch: (input: {
    key: string;
    studentId: string;
  }) => Effect.Effect<boolean, AppError>;
  readonly publishPosting: (input: {
    actorId: string;
    actorRole: string;
    companyId: string;
    postingId: string;
  }) => Effect.Effect<PostingDetail, AppError>;
  readonly reopenPosting: (input: {
    actorId: string;
    actorRole: string;
    companyId: string;
    postingId: string;
  }) => Effect.Effect<PostingDetail, AppError>;
  readonly updatePosting: (
    input: PostingWriteInput & { postingId: string }
  ) => Effect.Effect<PostingDetail, AppError>;
}

export class InternshipsRepository extends Context.Service<
  InternshipsRepository,
  InternshipsRepositoryContract
>()("catalyst-v2/internships/InternshipsRepository") {}
