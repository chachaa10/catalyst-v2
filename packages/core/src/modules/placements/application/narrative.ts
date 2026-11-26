import { Effect } from "effect";

import type { Actor } from "../../../shared/actor";
import {
  conflictError,
  notFoundError,
  validationError,
} from "../../../shared/errors";
import { authorize } from "../../identity/identity.public";
import { hoursGate, minutesLabel } from "../domain/lcc-workflow";
import { PlacementWorkflowRepository } from "./ports/placement-workflow-repository";

/**
 * The recorded total, the program target, and the two gates.
 * The student reads the own record. The adviser reads the assigned record.
 */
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
    return yield* notFoundError("Placement not found.");
  }
  return {
    ...progress,
    narrativeGate: hoursGate(progress.hours),
    pefGate: hoursGate(progress.hours),
  };
});

/**
 * The PEF download opens at the program target.
 * A change to a higher target pauses a new download. A signed PEF stays.
 */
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
      return yield* notFoundError("Placement not found.");
    }
    const gate = hoursGate(progress.hours);
    if (!gate.open) {
      return yield* conflictError(
        `${gate.reason} Recorded ${minutesLabel(progress.hours.recordedMinutes)}.`
      );
    }
    return {
      placementId: progress.placementId,
      recordedMinutes: progress.hours.recordedMinutes,
      targetMinutes: progress.hours.targetMinutes,
    };
  }
);

/** The student uploads the finished OJT Narrative Report. */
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
    return yield* validationError("Attach the finished report.");
  }
  const repository = yield* PlacementWorkflowRepository;
  return yield* repository.submitNarrative({
    actorId: input.actor.userId,
    documentId: input.documentId.trim(),
    placementId: input.placementId,
  });
});

/**
 * Only the adviser accepts the finished report, and that acceptance completes
 * OJT. The acceptance reads the current target and the recorded minutes again.
 */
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
    return yield* validationError("Write a reason with 5 characters or more.");
  }
  const repository = yield* PlacementWorkflowRepository;
  return yield* repository.decideNarrative({
    actor: input.actor,
    decision: input.decision,
    reason: input.reason?.trim() ?? "",
    submissionId: input.submissionId,
  });
});

/** The adviser queue of finished reports that wait for a decision. */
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
