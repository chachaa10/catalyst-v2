import { Effect } from "effect";

import type { Actor } from "../../../shared/actor";
import { forbiddenError, validationError } from "../../../shared/errors";
import { authorize } from "../../identity/identity.public";
import { PlacementWorkflowRepository } from "./ports/placement-workflow-repository";

/**
 * The Admin moves the adviser of record on a live placement.
 * The placement keeps its id and its status, the history stays, and the former
 * adviser loses access through the adviser scope. This path does not use the
 * older placement move, which reads the application origin only.
 */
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
