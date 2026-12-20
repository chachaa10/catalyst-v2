import { Effect } from "effect";

import type { PlacementConflictReason } from "./errors/conflict";
import type { PlacementNotFoundReason } from "./errors/not-found";
import {
  placementConflictError,
  placementNotFoundError,
} from "./placement-errors";
import type { PlacementWrite } from "./ports/placements-repository";

export const requirePlacement = <A>(
  result: PlacementWrite<A>,
  reasons: {
    notFound: PlacementNotFoundReason;
    stateBlocked: PlacementConflictReason;
  }
) =>
  "value" in result
    ? Effect.succeed(result.value)
    : Effect.fail(
        result.failure === "not_found"
          ? placementNotFoundError(reasons.notFound)
          : placementConflictError(reasons.stateBlocked)
      );
