import type { AuditInput } from "@core/modules/audit/audit.public";
import type { IdentityError } from "@core/modules/identity/application/identity-errors";
import type { TransactionService } from "@core/shared/transaction";
import { Context } from "effect";
import type { Effect } from "effect";

export interface DenialAuditWriterContract {
  readonly append: (
    input: AuditInput
  ) => Effect.Effect<void, IdentityError, TransactionService>;
}

export class DenialAuditWriter extends Context.Service<
  DenialAuditWriter,
  DenialAuditWriterContract
>()("catalyst-v2/identity/DenialAuditWriter") {}
