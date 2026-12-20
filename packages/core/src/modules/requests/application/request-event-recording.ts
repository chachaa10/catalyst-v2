import type { AuditInput } from "@core/modules/audit/audit.public";
import { recordAuditEvent } from "@core/modules/audit/audit.public";
import { Effect } from "effect";

import type { RequestDatabaseReason } from "./request-errors";
import { requestDatabaseError } from "./request-errors";

export const recordRequestAudits = (
  events: readonly AuditInput[],
  reason: RequestDatabaseReason
) =>
  Effect.forEach(
    events,
    (event) =>
      recordAuditEvent(event).pipe(
        Effect.mapError((cause) => requestDatabaseError(reason, cause))
      ),
    { discard: true }
  );
