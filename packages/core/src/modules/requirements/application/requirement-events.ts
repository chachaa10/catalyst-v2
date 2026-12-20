import type { AuditInput } from "@core/modules/audit/audit.public";
import { recordAuditEvent } from "@core/modules/audit/audit.public";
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
