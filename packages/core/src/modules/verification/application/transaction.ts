import { authorize } from "@core/modules/identity/identity.public";
import type { AuthorizeInput } from "@core/modules/identity/identity.public";
import { mapTransactionFailure } from "@core/shared/transaction";
import { Effect } from "effect";

import {
  verificationDatabaseError,
  verificationErrorFromIdentity,
} from "./verification-errors";
import type {
  VerificationDatabaseReason,
  VerificationError,
} from "./verification-errors";

export const authorizeVerification = (input: AuthorizeInput) =>
  authorize(input).pipe(Effect.mapError(verificationErrorFromIdentity));

export const inVerificationTransaction = <A, R>(
  reason: VerificationDatabaseReason,
  effect: Effect.Effect<A, VerificationError, R>
) =>
  mapTransactionFailure(effect, (cause) =>
    verificationDatabaseError(reason, cause)
  );
