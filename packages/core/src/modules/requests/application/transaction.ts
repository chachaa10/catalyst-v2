import { mapTransactionFailure } from "@core/shared/transaction";
import { Effect } from "effect";

import type { AuditOutcome } from "./ports/requests-repository";
import { requestDatabaseError } from "./request-errors";
import type { RequestDatabaseReason, RequestError } from "./request-errors";
import { recordRequestAudits } from "./request-event-recording";

export const inRequestTransaction = <A, R>(
  reason: RequestDatabaseReason,
  effect: Effect.Effect<AuditOutcome<A>, RequestError, R>
) =>
  mapTransactionFailure(
    effect.pipe(
      Effect.flatMap((outcome) =>
        Effect.as(
          recordRequestAudits(outcome.auditEvents, reason),
          outcome.value
        )
      )
    ),
    (cause) => requestDatabaseError(reason, cause)
  );
