import { TransactionError, withTransaction } from "@core/shared/transaction";
import { Effect } from "effect";

import type {
  NotificationDatabaseReason,
  NotificationError,
} from "./notification-errors";
import { notificationDatabaseError } from "./notification-errors";

export const inNotificationTransaction = <A, R>(
  reason: NotificationDatabaseReason,
  effect: Effect.Effect<A, NotificationError, R>
) =>
  withTransaction(effect).pipe(
    Effect.mapError((cause) =>
      cause instanceof TransactionError
        ? notificationDatabaseError(reason, cause)
        : cause
    )
  );
