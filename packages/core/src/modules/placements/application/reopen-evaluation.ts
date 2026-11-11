import { Effect } from "effect";

import type { Actor } from "../../../shared/actor";
import { forbiddenError, validationError } from "../../../shared/errors";
import { PlacementsRepository } from "./ports/placements-repository";

export const reopenEvaluation = Effect.fn("placements.reopenEvaluation")(
  function* reopenEvaluation(input: {
    actor: Actor;
    evaluationId: string;
    reason: string;
  }) {
    if (input.actor.role !== "admin") {
      return yield* forbiddenError("Only an admin can reopen an evaluation.");
    }
    if (input.reason.trim().length === 0) {
      return yield* validationError(
        "A reason is needed to reopen an evaluation."
      );
    }
    const repository = yield* PlacementsRepository;
    return yield* repository.reopenEvaluation({
      actorId: input.actor.userId,
      evaluationId: input.evaluationId,
      reason: input.reason.trim(),
    });
  }
);
