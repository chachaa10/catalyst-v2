import type { AuditInput } from "@core/modules/audit/audit.public";
import { recordAuditEvent } from "@core/modules/audit/audit.public";
import { Effect } from "effect";

import type { NotificationDatabaseReason } from "./notification-errors";
import { notificationDatabaseError } from "./notification-errors";

export const recordNotificationAudits = (
  events: readonly AuditInput[],
  reason: NotificationDatabaseReason
) =>
  Effect.forEach(
    events,
    (event) =>
      recordAuditEvent(event).pipe(
        Effect.mapError((cause) => notificationDatabaseError(reason, cause))
      ),
    { discard: true }
  );
