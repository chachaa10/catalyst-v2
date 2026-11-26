import { Context } from "effect";
import type { Effect } from "effect";

import type { AppError } from "../../../../shared/errors";

export interface EffectiveTerms {
  readonly version: string;
  readonly body: string;
  readonly effectiveAt: Date;
}

export interface TermsStatus {
  readonly current: EffectiveTerms | null;
  readonly pending: EffectiveTerms | null;
}

export interface TermsRepositoryShape {
  readonly status: (
    userId: string | null
  ) => Effect.Effect<TermsStatus, AppError>;
  readonly accept: (
    userId: string,
    version: string
  ) => Effect.Effect<"accepted" | "changed", AppError>;
}

export class TermsRepository extends Context.Service<
  TermsRepository,
  TermsRepositoryShape
>()("catalyst-v2/identity/TermsRepository") {}
