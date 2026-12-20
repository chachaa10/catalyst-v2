import type { NotificationError } from "@core/modules/notifications/application/notification-errors";
import type { TransactionService } from "@core/shared/transaction";
import type { Effect } from "effect";

export type RepositoryEffect<A> = Effect.Effect<
  A,
  NotificationError,
  TransactionService
>;
