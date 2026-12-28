import { hoursGate } from "@core/modules/ojt-records/domain/records-workflow";
import type { Actor } from "@core/shared/actor";
import { Effect } from "effect";

import { queueOjtStudentNotices, recordOjtAudits } from "./ojt-event-recording";
import { authorizeOjtRecords as authorize } from "./ojt-records-authorize";
import {
  ojtRecordsConflictError,
  ojtRecordsNotFoundError,
  ojtRecordsValidationError,
} from "./ojt-records-errors";
import { RecordsWorkflowRepository } from "./ports/records-workflow-repository";
import { inOjtRecordsTransaction } from "./transaction";

export const readPlacementProgress = Effect.fn(
  "ojt-records.readPlacementProgress"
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
  const repository = yield* RecordsWorkflowRepository;

  const progress = yield* repository.getProgress({
    actor: input.actor,
    placementId: input.placementId,
  });

  if (!progress) {
    return yield* ojtRecordsNotFoundError("placement");
  }

  const hours = {
    recordedMinutes: progress.officialMinutes,
    targetMinutes: progress.hours.targetMinutes,
  };

  return {
    ...progress,
    hours,
    narrativeGate: hoursGate(hours),
    pefGate: progress.pefUnlocked
      ? { open: true, reason: null }
      : {
          open: false,
          reason:
            progress.pefThresholdMinutes === null ||
            progress.pefThresholdMinutes <= 0
              ? "The school has not confirmed the PEF threshold for this program."
              : "The official credited hours do not reach the PEF threshold yet.",
        },
  };
});

export const openPefForm = Effect.fn("ojt-records.openPefForm")(
  function* openPefForm(input: { actor: Actor; placementId: string }) {
    yield* authorize({
      action: "read",
      actor: input.actor,
      resource: "completion",
      targetId: input.placementId,
      targetType: "placement",
    });
    const repository = yield* RecordsWorkflowRepository;

    const progress = yield* repository.getProgress({
      actor: input.actor,
      placementId: input.placementId,
    });

    if (!progress) {
      return yield* ojtRecordsNotFoundError("placement");
    }

    if (!progress.pefUnlocked) {
      const gateReason =
        progress.pefThresholdMinutes === null ||
        progress.pefThresholdMinutes <= 0
          ? "hours_target_missing"
          : "hours_short";

      return yield* ojtRecordsConflictError("gated_progress", {
        gate: gateReason,
        recordedMinutes: progress.officialMinutes,
      });
    }

    return {
      officialMinutes: progress.officialMinutes,
      pefThresholdMinutes: progress.pefThresholdMinutes,
      placementId: progress.placementId,
      recordedMinutes: progress.officialMinutes,
      targetMinutes: progress.pefThresholdMinutes,
    };
  }
);

export const submitNarrativeReport = Effect.fn(
  "ojt-records.submitNarrativeReport"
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
    return yield* ojtRecordsValidationError("narrative_report_required", {
      field: "documentId",
    });
  }

  const repository = yield* RecordsWorkflowRepository;

  return yield* inOjtRecordsTransaction(
    "submit_report",
    Effect.gen(function* submitNarrativeTransaction() {
      const outcome = yield* repository.submitNarrative({
        actorId: input.actor.userId,
        documentId: input.documentId.trim(),
        placementId: input.placementId,
      });

      yield* recordOjtAudits(outcome.auditEvents, "submit_report");

      return outcome.narrative;
    })
  );
});

export const decideNarrativeReport = Effect.fn(
  "ojt-records.decideNarrativeReport"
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
    return yield* ojtRecordsValidationError("reason_too_short", {
      field: "reason",
    });
  }

  const repository = yield* RecordsWorkflowRepository;

  return yield* inOjtRecordsTransaction(
    "save_report_decision",
    Effect.gen(function* decideNarrativeTransaction() {
      const outcome = yield* repository.decideNarrative({
        actor: input.actor,
        decision: input.decision,
        reason: input.reason?.trim() ?? "",
        submissionId: input.submissionId,
      });

      yield* recordOjtAudits(outcome.auditEvents, "save_report_decision");
      yield* queueOjtStudentNotices(
        outcome.noticeEvents,
        "save_report_decision"
      );

      return outcome.narrative;
    })
  );
});

export const listNarrativeQueue = Effect.fn("ojt-records.listNarrativeQueue")(
  function* listNarrativeQueue(input: { actor: Actor }) {
    yield* authorize({
      action: "read",
      actor: input.actor,
      resource: "narrative_report",
      targetType: "narrative_report",
    });
    const repository = yield* RecordsWorkflowRepository;

    return yield* repository.listNarratives({ actor: input.actor });
  }
);
