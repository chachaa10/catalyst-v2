import { authorize } from "@catalyst-v2/core/identity";
import { Effect } from "effect";

import type { Actor } from "../../../shared/actor";
import type { PlacementStatus } from "../domain/placement-policy";
import { PlacementsRepository } from "./ports/placements-repository";

export const listPlacements = Effect.fn("placements.listPlacements")(
  function* listPlacements(input: {
    actor: Actor;
    search: string;
    status?: PlacementStatus;
  }) {
    yield* authorize({
      action: "read",
      actor: input.actor,
      resource: "placement",
      targetId: null,
      targetType: "placement",
    });
    const repository = yield* PlacementsRepository;
    return yield* repository.listPlacements({
      search: input.search,
      status: input.status,
      viewer: {
        companyId:
          input.actor.scopeType === "company" ? input.actor.scopeId : null,
        role: input.actor.role,
        userId: input.actor.userId,
      },
    });
  }
);
