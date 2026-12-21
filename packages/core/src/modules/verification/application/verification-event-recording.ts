import type { AuditInput } from "@core/modules/audit/audit.public";
import { recordAuditEvent } from "@core/modules/audit/audit.public";
import { Effect } from "effect";

import type { VerificationDatabaseReason } from "./verification-errors";
import { verificationDatabaseError } from "./verification-errors";

export const recordVerificationAudits = (
  events: readonly AuditInput[],
  reason: VerificationDatabaseReason
) =>
  Effect.forEach(
    events,
    (event) =>
      recordAuditEvent(event).pipe(
        Effect.mapError((cause) => verificationDatabaseError(reason, cause))
      ),
    { discard: true }
  );
