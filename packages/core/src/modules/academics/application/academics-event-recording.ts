import type { AuditInput } from "@core/modules/audit/audit.public";
import { recordAuditEvent } from "@core/modules/audit/audit.public";
import { Effect } from "effect";

import type { AcademicsDatabaseReason } from "./academics-errors";
import { academicsDatabaseError } from "./academics-errors";

export const recordAcademicsAudits = (
  events: readonly AuditInput[],
  reason: AcademicsDatabaseReason
) =>
  Effect.forEach(
    events,
    (event) =>
      recordAuditEvent(event).pipe(
        Effect.mapError((cause) => academicsDatabaseError(reason, cause))
      ),
    { discard: true }
  );
