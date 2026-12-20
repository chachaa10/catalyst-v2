import { TransactionError, withTransaction } from "@core/shared/transaction";
import { Effect } from "effect";

import type { PlacementDatabaseReason } from "./errors/database";
import type { PlacementError } from "./placement-errors";
import { placementDatabaseError } from "./placement-errors";

export const inPlacementTransaction = <A, R>(
  reason: PlacementDatabaseReason,
  effect: Effect.Effect<A, PlacementError, R>
) =>
  withTransaction(effect).pipe(
    Effect.mapError((cause) =>
      cause instanceof TransactionError
        ? placementDatabaseError(reason, cause)
        : cause
    )
  );
