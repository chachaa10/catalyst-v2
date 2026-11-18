import { authorize } from "@catalyst-v2/core/identity";
import { Effect } from "effect";

import type { Actor } from "../../../shared/actor";
import { validationError } from "../../../shared/errors";
import { requirePlacement } from "./placement-write";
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
      return yield* validationError("A reason is needed to end a placement.");
    }
    const effectiveDate = new Date(input.effectiveDate);
    if (Number.isNaN(effectiveDate.getTime())) {
      return yield* validationError("An effective date is needed.");
    }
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
