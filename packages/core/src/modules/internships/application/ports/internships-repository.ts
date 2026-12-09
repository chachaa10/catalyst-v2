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
