import { Effect } from "effect";

import type { Actor } from "../../../shared/actor";
import { forbiddenError, notFoundError } from "../../../shared/errors";
import { PlacementsRepository } from "./ports/placements-repository";

export const getPlacement = Effect.fn("placements.getPlacement")(
  function* getPlacement(input: { actor: Actor; placementId: string }) {
    if (input.actor.role !== "admin") {
      return yield* forbiddenError("Only an admin can read placements.");
    }
    const repository = yield* PlacementsRepository;
    const row = yield* repository.getPlacement(input.placementId);
    if (row === null) {
      return yield* notFoundError("Placement not found.");
    }
    return row;
  }
);
