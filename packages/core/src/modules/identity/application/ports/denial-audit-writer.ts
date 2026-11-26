import { Context } from "effect";
import type { Effect } from "effect";

import type { AppError } from "../../../../shared/errors";
import type { AuditInput } from "../../../audit/domain/audit";

/**
 * The guard writes the denial row through this narrow port.
 * The audit module owns the row shape. This port keeps the guard free of a
 * module cycle, and the adapter writes the same shape.
 */
export interface DenialAuditWriterShape {
  readonly append: (input: AuditInput) => Effect.Effect<void, AppError>;
}

export class DenialAuditWriter extends Context.Service<
  DenialAuditWriter,
  DenialAuditWriterShape
>()("catalyst-v2/identity/DenialAuditWriter") {}
