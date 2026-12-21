import type { PlacementDatabaseReason } from "@core/modules/placements/application/placement-errors";
import {
  isPlacementError,
  placementDatabaseError,
} from "@core/modules/placements/application/placement-errors";

export const asPlacementError = (
  cause: unknown,
  reason: PlacementDatabaseReason
) => {
  if (isPlacementError(cause)) {
    return cause;
  }

  if (cause instanceof Error && isPlacementError(cause.cause)) {
    return cause.cause;
  }

  return placementDatabaseError(reason, cause);
};
