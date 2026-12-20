import { TransactionError, withTransaction } from "@core/shared/transaction";
import { Effect } from "effect";

import { identityDatabaseError } from "./identity-errors";
import type { IdentityDatabaseReason, IdentityError } from "./identity-errors";

export const inIdentityTransaction = <A, R>(
  reason: IdentityDatabaseReason,
  effect: Effect.Effect<A, IdentityError, R>
) =>
  withTransaction(effect).pipe(
    Effect.mapError((cause) =>
      cause instanceof TransactionError
        ? identityDatabaseError(reason, cause)
        : cause
    )
  );
