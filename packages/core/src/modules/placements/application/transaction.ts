import { mapTransactionFailure } from "@core/shared/transaction";
import type { Effect } from "effect";

import type { PlacementDatabaseReason } from "./errors/database";
import type { PlacementError } from "./placement-errors";
import { placementDatabaseError } from "./placement-errors";

export const inPlacementTransaction = <A, R>(
  reason: PlacementDatabaseReason,
  effect: Effect.Effect<A, PlacementError, R>
) =>
  mapTransactionFailure(effect, (cause) =>
    placementDatabaseError(reason, cause)
  );
