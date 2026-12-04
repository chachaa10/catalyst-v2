import type { AuditInput } from "@core/modules/audit/domain/audit";
import type { AppError } from "@core/shared/errors";
import { Context } from "effect";
import type { Effect } from "effect";

export interface DenialAuditWriterContract {
  readonly append: (input: AuditInput) => Effect.Effect<void, AppError>;
}

export class DenialAuditWriter extends Context.Service<
  DenialAuditWriter,
  DenialAuditWriterContract
>()("catalyst-v2/identity/DenialAuditWriter") {}
