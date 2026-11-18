import { Context } from "effect";
import type { Effect } from "effect";

import type { AppError } from "../../../../shared/errors";

/**
 * The reporting module owns this data access.
 * A use case calls the port. The persistence layer implements it.
 */
export interface ReportingRepositoryShape {
  readonly ping: () => Effect.Effect<string, AppError>;
}

export class ReportingRepository extends Context.Service<
  ReportingRepository,
  ReportingRepositoryShape
>()("catalyst-v2/reporting/ReportingRepository") {}
