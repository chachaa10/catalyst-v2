import { authorize } from "@catalyst-v2/core/identity";
import type { Actor } from "@core/shared/actor";
import type { AppError } from "@core/shared/errors";
import { validationError } from "@core/shared/errors";
import { DateTime, Effect, Option } from "effect";

import { requirePlacement } from "./placement-write";
import { PlacementsRepository } from "./ports/placements-repository";

const fail = (error: AppError) => Effect.fail(error);

export const endPlacement = Effect.fn("placements.endPlacement")(
  function* endPlacement(input: {
    actor: Actor;
    effectiveDate: string;
    placementId: string;
    reason: string;
  }) {
    yield* authorize({
      action: "end",
      actor: input.actor,
      resource: "placement",
      targetId: input.placementId,
      targetType: "placement",
    });
    const reason = input.reason.trim();

    if (reason.length === 0) {
      return yield* fail(
        validationError("A reason is needed to end a placement.")
      );
    }

    const parsedEffectiveDate = DateTime.make(input.effectiveDate);

    if (Option.isNone(parsedEffectiveDate)) {
      return yield* fail(validationError("An effective date is needed."));
    }

    const effectiveDate = DateTime.toDate(parsedEffectiveDate.value);

    const repository = yield* PlacementsRepository;

    const result = yield* repository.endPlacement({
      actorId: input.actor.userId,
      effectiveDate,
      placementId: input.placementId,
      reason,
    });

    return yield* requirePlacement(result, {
      notFound: "Placement not found.",
      stateBlocked: "Only an active placement can end.",
    });
  }
);
