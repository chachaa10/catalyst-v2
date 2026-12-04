import { authorize } from "@core/modules/identity/identity.public";
import type { Actor } from "@core/shared/actor";
import { forbiddenError, validationError } from "@core/shared/errors";
import { Effect } from "effect";

import { PlacementWorkflowRepository } from "./ports/placement-workflow-repository";

export const reassignPlacementAdviser = Effect.fn(
  "placements.reassignPlacementAdviser"
)(function* reassignPlacementAdviser(input: {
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

  if (input.actor.role !== "admin") {
    return yield* forbiddenError("The reviewer handover belongs to the Admin.");
  }

  const reason = input.reason.trim();

  if (reason.length < 5) {
    return yield* validationError("Write a reason with 5 characters or more.");
  }

  if (input.adviserId.trim().length === 0) {
    return yield* validationError("Choose the new adviser.");
  }

  const repository = yield* PlacementWorkflowRepository;

  return yield* repository.reassignAdviser({
    actorId: input.actor.userId,
    actorRole: input.actor.role,
    adviserId: input.adviserId.trim(),
    placementId: input.placementId,
    reason: reason.slice(0, 500),
  });
});
