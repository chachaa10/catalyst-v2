import type { AuditInput } from "@core/modules/audit/audit.public";
import { recordAuditEvent } from "@core/modules/audit/audit.public";
import { Effect } from "effect";

import type { StudentDatabaseReason } from "./student-errors";
import { studentDatabaseError } from "./student-errors";

export const recordStudentAudits = (
  events: readonly AuditInput[],
  reason: StudentDatabaseReason
) =>
  Effect.forEach(
    events,
    (event) =>
      recordAuditEvent(event).pipe(
        Effect.mapError((cause) => studentDatabaseError(reason, cause))
      ),
    { discard: true }
  );
