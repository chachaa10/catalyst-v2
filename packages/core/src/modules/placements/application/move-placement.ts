import { authorize, getActor } from "@catalyst-v2/core/identity";
import { Effect } from "effect";

import type { Actor } from "../../../shared/actor";
import { validationError } from "../../../shared/errors";
import { requirePlacement } from "./placement-write";
import { PlacementsRepository } from "./ports/placements-repository";

export const movePlacement = Effect.fn("placements.movePlacement")(
  function* movePlacement(input: {
    actor: Actor;
    adviserId: string;
    placementId: string;
    reason: string;
  }) {
    yield* authorize({
      action: "move",
      actor: input.actor,
      resource: "placement",
      targetId: input.placementId,
      targetType: "placement",
    });
    const reason = input.reason.trim();
    if (reason.length === 0) {
      return yield* validationError("A reason is needed to move a placement.");
    }
    const adviser = yield* getActor({ userId: input.adviserId });
    if (adviser === null || adviser.role !== "adviser") {
      return yield* validationError("The new adviser is not active.");
    }
    const repository = yield* PlacementsRepository;
    const result = yield* repository.movePlacement({
      actorId: input.actor.userId,
      adviserId: input.adviserId,
      placementId: input.placementId,
      reason,
    });
    return yield* requirePlacement(result, {
      notFound: "Placement not found.",
      stateBlocked: "Only an active placement can move.",
    });
  }
);
