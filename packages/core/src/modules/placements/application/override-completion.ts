import { recordAuditEvent } from "@catalyst-v2/core/audit";
import { authorize } from "@catalyst-v2/core/identity";
import { Effect } from "effect";

import type { Actor } from "../../../shared/actor";
import {
  conflictError,
  notFoundError,
  validationError,
} from "../../../shared/errors";
import { checkCompletionGuard } from "../domain/placement-policy";
import { requirePlacement } from "./placement-write";
import { PlacementsRepository } from "./ports/placements-repository";

export const overrideCompletion = Effect.fn("placements.overrideCompletion")(
  function* overrideCompletion(input: {
    actor: Actor;
    placementId: string;
    reason: string;
  }) {
    yield* authorize({
      action: "override",
      actor: input.actor,
      resource: "completion",
      targetId: input.placementId,
      targetType: "placement",
    });
    const reason = input.reason.trim();
    if (reason.length === 0) {
      return yield* validationError(
        "A reason is needed to override completion."
      );
    }
    const repository = yield* PlacementsRepository;
    const current = yield* repository.getPlacement(input.placementId);
    if (current === null) {
      return yield* notFoundError("Placement not found.");
    }
    const guard = checkCompletionGuard({
      approvedHours: current.totals.approvedHours,
      courseHours: current.totals.courseHours,
      evaluations: current.evaluations,
    });
    if (!guard.passed) {
      yield* recordAuditEvent({
        action: "completion.override",
        actorId: input.actor.userId,
        actorRole: input.actor.role,
        metadata: {
          adviserEvaluationId: guard.adviserEvaluationId,
          approvedHours: guard.approvedHours,
          courseHours: guard.courseHours,
          employerEvaluationId: guard.employerEvaluationId,
          hoursMet: guard.hoursMet,
          passed: guard.passed,
          placementId: input.placementId,
        },
        outcome: "denied",
        reason,
        targetId: current.completionId,
        targetType: "completion",
      });
      return yield* conflictError(
        guard.hoursMet
          ? "The completion needs both evaluations."
          : "The approved hours are short."
      );
    }
    const result = yield* repository.overrideCompletion({
      actorId: input.actor.userId,
      guard,
      placementId: input.placementId,
      reason,
    });
    return yield* requirePlacement(result, {
      notFound: "Placement not found.",
      stateBlocked: "Only an active placement can complete.",
    });
  }
);
