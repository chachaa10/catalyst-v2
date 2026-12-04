import { authorize } from "@catalyst-v2/core/identity";
import type { Actor } from "@core/shared/actor";
import { notFoundError } from "@core/shared/errors";
import { Effect } from "effect";

import { PlacementsRepository } from "./ports/placements-repository";

export const getPlacement = Effect.fn("placements.getPlacement")(
  function* getPlacement(input: { actor: Actor; placementId: string }) {
    yield* authorize({
      action: "read",
      actor: input.actor,
      resource: "placement",
      targetId: input.placementId,
      targetType: "placement",
    });
    const repository = yield* PlacementsRepository;

    const row = yield* repository.getPlacement(input.placementId, {
      companyId:
        input.actor.scopeType === "company" ? input.actor.scopeId : null,
      role: input.actor.role,
      userId: input.actor.userId,
    });

    if (row === null) {
      return yield* notFoundError("Placement not found.");
    }

    return row;
  }
);
