import type { AuditInput } from "@core/modules/audit/audit.public";
import { recordAuditEvent } from "@core/modules/audit/audit.public";
import { Effect } from "effect";

import type { InternshipDatabaseReason } from "./errors/database";
import { internshipDatabaseError } from "./internship-errors";

export const recordInternshipAudits = (
  events: readonly AuditInput[],
  reason: InternshipDatabaseReason
) =>
  Effect.forEach(
    events,
    (event) =>
      recordAuditEvent(event).pipe(
        Effect.mapError((cause) => internshipDatabaseError(reason, cause))
      ),
    { discard: true }
  );
