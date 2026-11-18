import { authorize } from "@catalyst-v2/core/identity";
import { Effect } from "effect";

import type { Actor } from "../../../shared/actor";
import { validationError } from "../../../shared/errors";
import { requirePlacement } from "./placement-write";
import { PlacementsRepository } from "./ports/placements-repository";

export const reopenEvaluation = Effect.fn("placements.reopenEvaluation")(
  function* reopenEvaluation(input: {
    actor: Actor;
    evaluationId: string;
    reason: string;
  }) {
    yield* authorize({
      action: "reopen",
      actor: input.actor,
      resource: "evaluation",
      targetId: input.evaluationId,
      targetType: "evaluation",
    });
    const reason = input.reason.trim();
    if (reason.length === 0) {
      return yield* validationError(
        "A reason is needed to reopen an evaluation."
      );
    }
    const repository = yield* PlacementsRepository;
    const result = yield* repository.reopenEvaluation({
      actorId: input.actor.userId,
      evaluationId: input.evaluationId,
      reason,
    });
    return yield* requirePlacement(result, {
      notFound: "Evaluation not found.",
      stateBlocked: "Only a submitted evaluation can reopen.",
    });
  }
);
