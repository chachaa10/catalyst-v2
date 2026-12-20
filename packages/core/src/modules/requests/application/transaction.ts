import { TransactionError, withTransaction } from "@core/shared/transaction";
import { Effect } from "effect";

import { requestDatabaseError } from "./request-errors";
import type { RequestDatabaseReason, RequestError } from "./request-errors";

export const inRequestTransaction = <A, R>(
  reason: RequestDatabaseReason,
  effect: Effect.Effect<A, RequestError, R>
) =>
  withTransaction(effect).pipe(
    Effect.mapError((cause) =>
      cause instanceof TransactionError
        ? requestDatabaseError(reason, cause)
        : cause
    )
  );
