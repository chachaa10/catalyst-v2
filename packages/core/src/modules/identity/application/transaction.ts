import { mapTransactionFailure } from "@core/shared/transaction";
import type { Effect } from "effect";

import { identityDatabaseError } from "./identity-errors";
import type { IdentityDatabaseReason, IdentityError } from "./identity-errors";

export const inIdentityTransaction = <A, R>(
  reason: IdentityDatabaseReason,
  effect: Effect.Effect<A, IdentityError, R>
) =>
  mapTransactionFailure(effect, (cause) =>
    identityDatabaseError(reason, cause)
  );
