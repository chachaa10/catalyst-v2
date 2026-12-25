import { authorize } from "@core/modules/identity/identity.public";
import type { AuthorizeInput } from "@core/modules/identity/identity.public";
import { queueTransactionalEmail } from "@core/modules/notifications/notifications.public";
import { mapTransactionFailure } from "@core/shared/transaction";
import { Effect } from "effect";

import type { AuditOutcome } from "./audit-outcome";
import type { VerificationNoticeEvent } from "./ports/verification-workflow-repository";
import {
  verificationDatabaseError,
  verificationErrorFromIdentity,
} from "./verification-errors";
import type {
  VerificationDatabaseReason,
  VerificationError,
} from "./verification-errors";
import { recordVerificationAudits } from "./verification-event-recording";
import { queueVerificationNotices } from "./verification-notices";

export const authorizeVerification = (input: AuthorizeInput) =>
  authorize(input).pipe(Effect.mapError(verificationErrorFromIdentity));

export const inVerificationDatabaseTransaction = <A, R>(
  reason: VerificationDatabaseReason,
  effect: Effect.Effect<A, VerificationError, R>
) =>
  mapTransactionFailure(effect, (cause) =>
    verificationDatabaseError(reason, cause)
  );

export const inVerificationTransaction = <A, R>(
  reason: VerificationDatabaseReason,
  effect: Effect.Effect<
    AuditOutcome<A> & {
      readonly emailEvents?: readonly import("./ports/verification-workflow-repository").VerificationEmailEvent[];
      readonly noticeEvents?: readonly VerificationNoticeEvent[];
    },
    VerificationError,
    R
  >
) =>
  inVerificationDatabaseTransaction(
    reason,
    effect.pipe(
      Effect.flatMap((outcome) =>
        Effect.gen(function* commitVerificationOutcome() {
          yield* recordVerificationAudits(outcome.auditEvents, reason);

          if (outcome.noticeEvents !== undefined) {
            yield* queueVerificationNotices(outcome.noticeEvents, reason);
          }

          if (outcome.emailEvents !== undefined) {
            yield* Effect.forEach(
              outcome.emailEvents,
              (event) =>
                queueTransactionalEmail(event).pipe(
                  Effect.mapError((cause) =>
                    verificationDatabaseError(reason, cause)
                  )
                ),
              { discard: true }
            );
          }

          return outcome.value;
        })
      )
    )
  );
