import type { AuditInput } from "@core/modules/audit/audit.public";
import type { IdentityError } from "@core/modules/identity/application/identity-errors";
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
  ) => Effect.Effect<TermsSnapshot, IdentityError>;

  readonly accept: (
    input: TermsAcceptanceInput
  ) => Effect.Effect<
    { accepted: boolean; auditEvents: readonly AuditInput[] },
    IdentityError
  >;
}

export class TermsRepository extends Context.Service<
  TermsRepository,
  TermsRepositoryContract
>()("catalyst-v2/identity/TermsRepository") {}
