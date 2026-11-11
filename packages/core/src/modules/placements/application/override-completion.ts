import { Effect } from "effect";

import type { Actor } from "../../../shared/actor";
import { forbiddenError, validationError } from "../../../shared/errors";
import { PlacementsRepository } from "./ports/placements-repository";

export const overrideCompletion = Effect.fn("placements.overrideCompletion")(
  function* overrideCompletion(input: {
    actor: Actor;
    placementId: string;
    reason: string;
  }) {
    if (input.actor.role !== "admin") {
      return yield* forbiddenError("Only an admin can override completion.");
    }
    if (input.reason.trim().length === 0) {
      return yield* validationError(
        "A reason is needed to override completion."
      );
    }
    const repository = yield* PlacementsRepository;
    return yield* repository.overrideCompletion({
      actorId: input.actor.userId,
      placementId: input.placementId,
      reason: input.reason.trim(),
    });
  }
);
