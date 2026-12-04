import { authorize } from "@core/modules/identity/identity.public";
import {
  hoursGate,
  minutesLabel,
} from "@core/modules/placements/domain/lcc-workflow";
import type { Actor } from "@core/shared/actor";
import type { AppError } from "@core/shared/errors";
import {
  conflictError,
  notFoundError,
  validationError,
} from "@core/shared/errors";
import { Effect } from "effect";

import { PlacementWorkflowRepository } from "./ports/placement-workflow-repository";

const fail = (error: AppError) => Effect.fail(error);

export const readPlacementProgress = Effect.fn(
  "placements.readPlacementProgress"
)(function* readPlacementProgress(input: {
  actor: Actor;
  placementId: string;
}) {
  yield* authorize({
    action: "read",
    actor: input.actor,
    resource: "narrative_report",
    targetId: input.placementId,
    targetType: "placement",
  });
  const repository = yield* PlacementWorkflowRepository;

  const progress = yield* repository.getProgress({
    actor: input.actor,
    placementId: input.placementId,
  });

  if (!progress) {
    return yield* fail(notFoundError("Placement not found."));
  }

  return {
    ...progress,
    narrativeGate: hoursGate(progress.hours),
    pefGate: hoursGate(progress.hours),
  };
});

export const openPefForm = Effect.fn("placements.openPefForm")(
  function* openPefForm(input: { actor: Actor; placementId: string }) {
    yield* authorize({
      action: "read",
      actor: input.actor,
      resource: "completion",
      targetId: input.placementId,
      targetType: "placement",
    });
    const repository = yield* PlacementWorkflowRepository;

    const progress = yield* repository.getProgress({
      actor: input.actor,
      placementId: input.placementId,
    });

    if (!progress) {
      return yield* fail(notFoundError("Placement not found."));
    }

    const gate = hoursGate(progress.hours);

    if (!gate.open) {
      return yield* fail(
        conflictError(
          `${gate.reason} Recorded ${minutesLabel(progress.hours.recordedMinutes)}.`
        )
      );
    }

    return {
      placementId: progress.placementId,
      recordedMinutes: progress.hours.recordedMinutes,
      targetMinutes: progress.hours.targetMinutes,
    };
  }
);

export const submitNarrativeReport = Effect.fn(
  "placements.submitNarrativeReport"
)(function* submitNarrativeReport(input: {
  actor: Actor;
  documentId: string;
  placementId: string;
}) {
  yield* authorize({
    action: "create",
    actor: input.actor,
    resource: "narrative_report",
    targetId: input.placementId,
    targetType: "narrative_report",
  });

  if (input.documentId.trim().length === 0) {
    return yield* fail(validationError("Attach the finished report."));
  }

  const repository = yield* PlacementWorkflowRepository;

  return yield* repository.submitNarrative({
    actorId: input.actor.userId,
    documentId: input.documentId.trim(),
    placementId: input.placementId,
  });
});

export const decideNarrativeReport = Effect.fn(
  "placements.decideNarrativeReport"
)(function* decideNarrativeReport(input: {
  actor: Actor;
  decision: "accept" | "return";
  reason?: string | null;
  submissionId: string;
}) {
  yield* authorize({
    action: "decide",
    actor: input.actor,
    resource: "narrative_report",
    targetId: input.submissionId,
    targetType: "narrative_report",
  });

  if (input.decision === "return" && (input.reason ?? "").trim().length < 5) {
    return yield* fail(
      validationError("Write a reason with 5 characters or more.")
    );
  }

  const repository = yield* PlacementWorkflowRepository;

  return yield* repository.decideNarrative({
    actor: input.actor,
    decision: input.decision,
    reason: input.reason?.trim() ?? "",
    submissionId: input.submissionId,
  });
});

export const listNarrativeQueue = Effect.fn("placements.listNarrativeQueue")(
  function* listNarrativeQueue(input: { actor: Actor }) {
    yield* authorize({
      action: "read",
      actor: input.actor,
      resource: "narrative_report",
      targetType: "narrative_report",
    });
    const repository = yield* PlacementWorkflowRepository;

    return yield* repository.listNarratives({ actor: input.actor });
  }
);
