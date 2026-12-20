import { mapTransactionFailure } from "@core/shared/transaction";
import type { Effect } from "effect";

import { requestDatabaseError } from "./request-errors";
import type { RequestDatabaseReason, RequestError } from "./request-errors";

export const inRequestTransaction = <A, R>(
  reason: RequestDatabaseReason,
  effect: Effect.Effect<A, RequestError, R>
) =>
  mapTransactionFailure(effect, (cause) => requestDatabaseError(reason, cause));
