import { Context } from "effect";
import type { Effect } from "effect";

import type { AppError } from "../../../../shared/errors";
import type {
  PostingDetail,
  PostingInput,
  PostingRow,
} from "../../domain/posting";
import type { PostingFacts, PostingStatus } from "../../domain/posting-policy";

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
  /** The employer company. The read covers these postings only. */
  companyId?: string | null;
  /** The signed-in user. A student read resolves the own program from it. */
  userId: string;
  role: string;
  search: string;
  status?: PostingStatus;
}

export interface InternshipsRepositoryShape {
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
  /** The facts that the guards read, or `null` when the posting is absent. */
  readonly getPostingFacts: (
    id: string
  ) => Effect.Effect<PostingFacts | null, AppError>;
  readonly getPosting: (
    id: string
  ) => Effect.Effect<PostingDetail | null, AppError>;
  /** The program choices for a posting form. It holds no hours target. */
  readonly listProgramOptions: () => Effect.Effect<ProgramOption[], AppError>;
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
  InternshipsRepositoryShape
>()("catalyst-v2/internships/InternshipsRepository") {}
