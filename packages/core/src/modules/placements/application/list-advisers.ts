import { authorize } from "@catalyst-v2/core/identity";
import { Effect } from "effect";

import type { Actor } from "../../../shared/actor";
import { PlacementsRepository } from "./ports/placements-repository";

/** The active advisers that a placement can move to. */
export const listAdvisers = Effect.fn("placements.listAdvisers")(
  function* listAdvisers(input: { actor: Actor }) {
    // The list serves the Admin handover, so it needs the move grant.
    yield* authorize({
      action: "move",
      actor: input.actor,
      resource: "placement",
      targetId: null,
      targetType: "placement",
    });
    const repository = yield* PlacementsRepository;
    return yield* repository.listAdvisers();
  }
);
