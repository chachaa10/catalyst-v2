import type { AuditInput } from "@core/modules/audit/audit.public";
import { recordAuditEvent } from "@core/modules/audit/audit.public";
import { queueAdminNotice } from "@core/modules/notifications/notifications.public";
import { Effect } from "effect";

import type { OrganizationsDatabaseReason } from "./organizations-errors";
import { organizationsDatabaseError } from "./organizations-errors";
import type { NoticeEvent } from "./ports/organizations-repository";

export const recordOrganizationAudits = (
  events: readonly AuditInput[],
  reason: OrganizationsDatabaseReason
) =>
  Effect.forEach(
    events,
    (event) =>
      recordAuditEvent(event).pipe(
        Effect.mapError((cause) => organizationsDatabaseError(reason, cause))
      ),
    { discard: true }
  );

export const queueOrganizationNotices = (
  events: readonly NoticeEvent[],
  reason: OrganizationsDatabaseReason
) =>
  Effect.forEach(
    events,
    (event) =>
      queueAdminNotice(event).pipe(
        Effect.mapError((cause) => organizationsDatabaseError(reason, cause))
      ),
    { discard: true }
  );
