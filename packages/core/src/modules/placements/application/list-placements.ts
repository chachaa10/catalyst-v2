import type { PlacementStatus } from "@core/modules/placements/domain/placement-policy";
import type { Actor } from "@core/shared/actor";
import { Effect } from "effect";

import { authorizePlacement as authorize } from "./placement-authorize";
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

    const query: Parameters<typeof repository.listPlacements>[0] = {
      search: input.search,
      viewer: {
        companyId:
          input.actor.scopeType === "company" ? input.actor.scopeId : null,
        role: input.actor.role,
        userId: input.actor.userId,
      },
    };

    if (input.status !== undefined) {
      query.status = input.status;
    }

    return yield* repository.listPlacements(query);
  }
);
