import type { Actor } from "@core/shared/actor";
import { Effect } from "effect";

import { authorizePlacement as authorize } from "./placement-authorize";
import {
  placementForbiddenError,
  placementValidationError,
} from "./placement-errors";
import { commitPlacementWrite } from "./placement-writes";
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
    return yield* placementForbiddenError("reviewer_handover_admin_only");
  }

  const reason = input.reason.trim();

  if (reason.length < 5) {
    return yield* placementValidationError("reason_too_short", {
      field: "reason",
    });
  }

  if (input.adviserId.trim().length === 0) {
    return yield* placementValidationError("reassign_adviser_required", {
      field: "adviserId",
    });
  }

  const repository = yield* PlacementWorkflowRepository;

  return yield* commitPlacementWrite(
    "reassign_adviser",
    repository.reassignAdviser({
      actorId: input.actor.userId,
      actorRole: input.actor.role,
      adviserId: input.adviserId.trim(),
      placementId: input.placementId,
      reason: reason.slice(0, 500),
    })
  );
});
