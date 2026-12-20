import { mapTransactionFailure } from "@core/shared/transaction";
import type { Effect } from "effect";

import type {
  NotificationDatabaseReason,
  NotificationError,
} from "./notification-errors";
import { notificationDatabaseError } from "./notification-errors";

export const inNotificationTransaction = <A, R>(
  reason: NotificationDatabaseReason,
  effect: Effect.Effect<A, NotificationError, R>
) =>
  mapTransactionFailure(effect, (cause) =>
    notificationDatabaseError(reason, cause)
  );
