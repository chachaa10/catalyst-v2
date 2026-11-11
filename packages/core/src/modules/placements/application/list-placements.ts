import { Effect } from "effect";

import type { Actor } from "../../../shared/actor";
import { forbiddenError } from "../../../shared/errors";
import type { PlacementStatus } from "../domain/placement-policy";
import { PlacementsRepository } from "./ports/placements-repository";

export const listPlacements = Effect.fn("placements.listPlacements")(
  function* listPlacements(input: {
    actor: Actor;
    search: string;
    status?: PlacementStatus;
  }) {
    if (input.actor.role !== "admin") {
      return yield* forbiddenError("Only an admin can read placements.");
    }
    const repository = yield* PlacementsRepository;
    return yield* repository.listPlacements({
      search: input.search,
      status: input.status,
    });
  }
);
