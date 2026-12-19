import type { AppError } from "@core/shared/errors";
import { Context } from "effect";
import type { Effect } from "effect";

export interface TermsSnapshot {
  readonly effective: {
    readonly body: string | null;
    readonly effectiveAt: Date;
    readonly publishedAt: Date;
    readonly version: string;
  } | null;
  readonly accepted: {
    readonly effectiveAt: Date;
    readonly publishedAt: Date;
    readonly version: string;
  } | null;
}

export interface TermsAcceptanceInput {
  readonly userId: string;
  readonly version: string;
  readonly actorRole: string;
  readonly requestId: string | null;
}

export interface TermsRepositoryContract {
  readonly load: (
    userId: string | null
  ) => Effect.Effect<TermsSnapshot, AppError>;

  readonly accept: (
    input: TermsAcceptanceInput
  ) => Effect.Effect<boolean, AppError>;
}

export class TermsRepository extends Context.Service<
  TermsRepository,
  TermsRepositoryContract
>()("catalyst-v2/identity/TermsRepository") {}
