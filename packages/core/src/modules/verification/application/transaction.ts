import { authorize } from "@core/modules/identity/identity.public";
import type { AuthorizeInput } from "@core/modules/identity/identity.public";
import { mapTransactionFailure } from "@core/shared/transaction";
import { Effect } from "effect";

import type { AuditOutcome } from "./audit-outcome";
import {
  verificationDatabaseError,
  verificationErrorFromIdentity,
} from "./verification-errors";
import type {
  VerificationDatabaseReason,
  VerificationError,
} from "./verification-errors";
import { recordVerificationAudits } from "./verification-event-recording";

export const authorizeVerification = (input: AuthorizeInput) =>
  authorize(input).pipe(Effect.mapError(verificationErrorFromIdentity));

export const inVerificationTransaction = <A, R>(
  reason: VerificationDatabaseReason,
  effect: Effect.Effect<AuditOutcome<A>, VerificationError, R>
) =>
  mapTransactionFailure(
    effect.pipe(
      Effect.flatMap((outcome) =>
        Effect.as(
          recordVerificationAudits(outcome.auditEvents, reason),
          outcome.value
        )
      )
    ),
    (cause) => verificationDatabaseError(reason, cause)
  );
