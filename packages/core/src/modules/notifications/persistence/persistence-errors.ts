import type { NotificationDatabaseReason } from "@core/modules/notifications/application/notification-errors";
import {
  isNotificationError,
  notificationDatabaseError,
} from "@core/modules/notifications/application/notification-errors";

export const asNotificationError = (
  cause: unknown,
  reason: NotificationDatabaseReason
) => {
  if (isNotificationError(cause)) {
    return cause;
  }

  if (cause instanceof Error && isNotificationError(cause.cause)) {
    return cause.cause;
  }

  return notificationDatabaseError(reason, cause);
};
