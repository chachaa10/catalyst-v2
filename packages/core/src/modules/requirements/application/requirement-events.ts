import type { AuditInput } from "@core/modules/audit/audit.public";
import { recordAuditEvent } from "@core/modules/audit/audit.public";
import type { StudentNoticeInput } from "@core/modules/notifications/notifications.public";
import { queueStudentNotice } from "@core/modules/notifications/notifications.public";
import { Effect } from "effect";

import type { RequirementsDatabaseReason } from "./errors/database";
import { requirementsDatabaseError } from "./requirements-errors";

export const recordRequirementAudits = (
  events: readonly AuditInput[],
  reason: RequirementsDatabaseReason
) =>
  Effect.forEach(
    events,
    (event) =>
      recordAuditEvent(event).pipe(
        Effect.mapError((cause) => requirementsDatabaseError(reason, cause))
      ),
    { discard: true }
  );

export const queueRequirementNotices = (
  events: readonly StudentNoticeInput[],
  reason: RequirementsDatabaseReason
) =>
  Effect.forEach(
    events,
    (event) =>
      queueStudentNotice(event).pipe(
        Effect.mapError((cause) => requirementsDatabaseError(reason, cause))
      ),
    { discard: true }
  );
