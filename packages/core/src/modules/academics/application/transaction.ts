import { mapTransactionFailure } from "@core/shared/transaction";
import { Effect } from "effect";

import type { AcademicsDatabaseReason } from "./academics-errors";
import { academicsDatabaseError } from "./academics-errors";
import { recordAcademicsAudits } from "./academics-event-recording";
import type { AuditOutcome } from "./ports/academics-repository";

export const inAcademicsTransaction = <A, E, R>(
  reason: AcademicsDatabaseReason,
  effect: Effect.Effect<AuditOutcome<A>, E, R>
) =>
  mapTransactionFailure(
    effect.pipe(
      Effect.flatMap((outcome) =>
        Effect.as(
          recordAcademicsAudits(outcome.auditEvents, reason),
          outcome.value
        )
      )
    ),
    (cause) => academicsDatabaseError(reason, cause)
  );
