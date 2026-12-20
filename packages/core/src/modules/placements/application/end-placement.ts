import type { Actor } from "@core/shared/actor";
import { DateTime, Effect, Option } from "effect";

import { authorizePlacement as authorize } from "./placement-authorize";
import { placementValidationError } from "./placement-errors";
import { requirePlacement } from "./placement-write";
import { commitPlacementWrite } from "./placement-writes";
import { PlacementsRepository } from "./ports/placements-repository";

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
      return yield* placementValidationError("end_reason_required");
    }

    const parsedEffectiveDate = DateTime.make(input.effectiveDate);

    if (Option.isNone(parsedEffectiveDate)) {
      return yield* placementValidationError("effective_date_required");
    }

    const effectiveDate = DateTime.toDate(parsedEffectiveDate.value);

    const repository = yield* PlacementsRepository;

    const result = yield* commitPlacementWrite(
      "write_placement",
      repository.endPlacement({
        actorId: input.actor.userId,
        effectiveDate,
        placementId: input.placementId,
        reason,
      })
    );

    return yield* requirePlacement(result, {
      notFound: "placement",
      stateBlocked: "placement_not_active_end",
    });
  }
);
