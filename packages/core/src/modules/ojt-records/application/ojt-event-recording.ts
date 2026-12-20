import type { AuditInput } from "@core/modules/audit/audit.public";
import { recordAuditEvent } from "@core/modules/audit/audit.public";
import type { StudentNoticeInput } from "@core/modules/notifications/notifications.public";
import { queueStudentNotice } from "@core/modules/notifications/notifications.public";
import { Effect } from "effect";

import type { OjtRecordsDatabaseReason } from "./errors/database";
import { ojtRecordsDatabaseError } from "./ojt-records-errors";

export const recordOjtAudits = (
  events: readonly AuditInput[],
  reason: OjtRecordsDatabaseReason
) =>
  Effect.forEach(
    events,
    (event) =>
      recordAuditEvent(event).pipe(
        Effect.mapError((cause) => ojtRecordsDatabaseError(reason, cause))
      ),
    { discard: true }
  );

export const queueOjtStudentNotices = (
  events: readonly StudentNoticeInput[],
  reason: OjtRecordsDatabaseReason
) =>
  Effect.forEach(
    events,
    (event) =>
      queueStudentNotice(event).pipe(
        Effect.mapError((cause) => ojtRecordsDatabaseError(reason, cause))
      ),
    { discard: true }
  );
