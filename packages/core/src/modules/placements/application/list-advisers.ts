import type { Actor } from "@core/shared/actor";
import { Effect } from "effect";

import { authorizePlacement as authorize } from "./placement-authorize";
import { PlacementsRepository } from "./ports/placements-repository";

export const listAdvisers = Effect.fn("placements.listAdvisers")(
  function* listAdvisers(input: { actor: Actor }) {
    yield* authorize({
      action: "move",
      actor: input.actor,
      resource: "placement",
      targetId: null,
      targetType: "placement",
    });
    const repository = yield* PlacementsRepository;

    return yield* repository.listAdvisers({});
  }
);
