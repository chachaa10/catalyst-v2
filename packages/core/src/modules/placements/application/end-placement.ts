import { Effect } from "effect";

import type { Actor } from "../../../shared/actor";
import { forbiddenError, validationError } from "../../../shared/errors";
import { PlacementsRepository } from "./ports/placements-repository";

export const endPlacement = Effect.fn("placements.endPlacement")(
  function* endPlacement(input: {
    actor: Actor;
    placementId: string;
    reason: string;
  }) {
    if (input.actor.role !== "admin") {
      return yield* forbiddenError("Only an admin can end a placement.");
    }
    if (input.reason.trim().length === 0) {
      return yield* validationError("A reason is needed to end a placement.");
    }
    const repository = yield* PlacementsRepository;
    return yield* repository.endPlacement({
      actorId: input.actor.userId,
      placementId: input.placementId,
      reason: input.reason.trim(),
    });
  }
);
