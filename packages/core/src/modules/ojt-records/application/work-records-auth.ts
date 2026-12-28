import type { Actor } from "@core/shared/actor";
import { Effect } from "effect";

import {
  ojtRecordsForbiddenError,
  ojtRecordsNotFoundError,
} from "./ojt-records-errors";
import type {
  WorkPlacementContext,
  WorkRecordsRepository,
} from "./ports/work-records-repository";

export const loadWorkPlacement = (
  repository: WorkRecordsRepository["Service"],
  placementId: string
) =>
  Effect.gen(function* loadWorkPlacementEffect() {
    const placement = yield* repository.readPlacementBySlug(placementId.trim());

    if (placement === null) {
      return yield* ojtRecordsNotFoundError("placement");
    }

    return placement;
  });

export const requireAdviserPlacement = (
  repository: WorkRecordsRepository["Service"],
  placement: WorkPlacementContext,
  actor: Actor
) =>
  Effect.gen(function* requireAdviserPlacementEffect() {
    if (actor.role !== "adviser") {
      return yield* ojtRecordsForbiddenError("action_not_allowed");
    }

    if (placement.adviserId !== actor.userId) {
      return yield* ojtRecordsNotFoundError("placement");
    }

    const assigned = yield* repository.hasActiveAdviserAssignment({
      adviserId: actor.userId,
      programId: placement.programId,
      sectionId: placement.sectionId,
      termId: placement.termId,
    });

    if (!assigned) {
      return yield* ojtRecordsNotFoundError("placement");
    }

    return placement;
  });

export const requireStudentPlacement = (
  placement: WorkPlacementContext,
  actor: Actor
) =>
  Effect.gen(function* requireStudentPlacementEffect() {
    if (actor.role !== "student") {
      return yield* ojtRecordsForbiddenError("action_not_allowed");
    }

    if (placement.studentId !== actor.userId) {
      return yield* ojtRecordsNotFoundError("placement");
    }

    return placement;
  });
