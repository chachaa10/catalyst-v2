import type { AuditInput } from "@core/modules/audit/audit.public";
import { recordAuditEvent } from "@core/modules/audit/audit.public";
import { queueAdminNotice } from "@core/modules/notifications/notifications.public";
import { Effect } from "effect";

import type { ReportingNoticeEvent } from "./ports/reporting-repository";
import type { ReportingDatabaseReason } from "./reporting-errors";
import { reportingDatabaseError } from "./reporting-errors";

export const recordReportingAudits = (
  events: readonly AuditInput[],
  reason: ReportingDatabaseReason
) =>
  Effect.forEach(
    events,
    (event) =>
      recordAuditEvent(event).pipe(
        Effect.mapError((cause) => reportingDatabaseError(reason, cause))
      ),
    { discard: true }
  );

export const queueReportingAdminNotices = (
  events: readonly ReportingNoticeEvent[],
  reason: ReportingDatabaseReason
) =>
  Effect.forEach(
    events,
    (event) =>
      queueAdminNotice(event).pipe(
        Effect.mapError((cause) => reportingDatabaseError(reason, cause))
      ),
    { discard: true }
  );
