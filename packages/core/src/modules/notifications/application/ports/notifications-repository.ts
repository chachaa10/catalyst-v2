import { Context } from "effect";
import type { Effect } from "effect";

import type { AppError } from "../../../../shared/errors";

/**
 * The notifications module owns this data access.
 * A use case calls the port. The persistence layer implements it.
 */
export interface NotificationsRepositoryShape {
  readonly ping: () => Effect.Effect<string, AppError>;
}

export class NotificationsRepository extends Context.Service<
  NotificationsRepository,
  NotificationsRepositoryShape
>()("catalyst-v2/notifications/NotificationsRepository") {}
