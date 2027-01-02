import type { AuditInput } from "@core/modules/audit/audit.public";
import { recordAuditEvents } from "@core/modules/audit/audit.public";
import { Effect } from "effect";

import type { StudentDatabaseReason } from "./student-errors";
import { studentDatabaseError } from "./student-errors";

export const recordStudentAudits = (
  events: readonly AuditInput[],
  reason: StudentDatabaseReason
) =>
  recordAuditEvents(events).pipe(
    Effect.mapError((cause) => studentDatabaseError(reason, cause)),
    Effect.asVoid
  );
