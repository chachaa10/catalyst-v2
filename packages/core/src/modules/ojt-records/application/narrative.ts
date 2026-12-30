import {
  registerEvidence,
  openPrivateFile,
} from "@core/modules/documents/documents.public";
import { hoursGate } from "@core/modules/ojt-records/domain/records-workflow";
import type { narrativeReviewSchema } from "@core/modules/ojt-records/narrative-review.contract";
import type { Actor } from "@core/shared/actor";
import { Config, Effect, DateTime } from "effect";

import { archiveLimitMb } from "./narrative-documents";
import { queueOjtStudentNotices, recordOjtAudits } from "./ojt-event-recording";
import { authorizeOjtRecords as authorize } from "./ojt-records-authorize";
import {
  ojtRecordsDatabaseError,
  ojtRecordsConflictError,
  ojtRecordsForbiddenError,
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

  if (input.actor.role !== "adviser" && input.actor.role !== "student") {
    return yield* ojtRecordsForbiddenError("action_not_allowed");
  }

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

    if (input.actor.role !== "adviser" && input.actor.role !== "student") {
      return yield* ojtRecordsForbiddenError("action_not_allowed");
    }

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

export const narrativeLimitMb = Config.Int("NARRATIVE_MAX_MB").pipe(
  Config.withDefault(25),
  Effect.map((limit) => (limit > 0 ? limit : 25))
);

export const readNarrativeWorkspace = Effect.fn(
  "ojt-records.readNarrativeWorkspace"
)(function* readNarrativeWorkspace(input: {
  historyPage?: number;
  actor: Actor;
  placementId: string;
}) {
  const progress = yield* readPlacementProgress(input);
  const repository = yield* RecordsWorkflowRepository;

  const review = yield* readNarrativeReview(input);

  const files = yield* repository.readNarrativeFiles({
    actorId: input.actor.userId,
    placementId: input.placementId,
  });

  if (!files) {
    return yield* ojtRecordsNotFoundError("placement");
  }

  return {
    ...files,
    submitted: review.files.map(({ documentId, fileName, revision }) => ({
      documentId,
      fileName,
      revision,
    })),
    review,
    editable: files.editable && review.recordedAt === null,
    gate: progress.narrativeGate,
    hours: progress.hours,
    archiveMb: yield* archiveLimitMb,
    limitMb: yield* narrativeLimitMb,
  };
});

export const authorizeNarrativeDraft = (input: {
  actor: Actor;
  placementId: string;
}) =>
  authorize({
    action: "create",
    actor: input.actor,
    resource: "narrative_report",
    targetId: input.placementId,
    targetType: "placement",
  });

export const saveNarrativeDraft = Effect.fn("ojt-records.saveNarrativeDraft")(
  function* saveNarrativeDraft(input: {
    actor: Actor;
    placementId: string;
    fileName: string;
    storageKey: string;
    sizeBytes: number;
  }) {
    yield* authorizeNarrativeDraft(input);
    const limit = yield* narrativeLimitMb;
    const fileName = input.fileName.trim();

    if (
      !fileName.toLowerCase().endsWith(".pdf") ||
      fileName.length > 200 ||
      !Number.isSafeInteger(input.sizeBytes) ||
      input.sizeBytes < 5 ||
      input.sizeBytes > limit * 1024 * 1024
    ) {
      return yield* ojtRecordsValidationError("file_choose_again");
    }

    const repository = yield* RecordsWorkflowRepository;

    return yield* inOjtRecordsTransaction(
      "submit_report",
      Effect.gen(function* saveDraft() {
        const fileSlug = yield* registerEvidence({
          ...input,
          fileName,
          type: "narrative_report",
        }).pipe(
          Effect.mapError((cause) =>
            ojtRecordsDatabaseError("submit_report", cause)
          )
        );

        const documentId = yield* repository.saveNarrativeDraft({
          fileSlug,
          actorId: input.actor.userId,
          placementId: input.placementId,
        });

        if (documentId === null) {
          return yield* ojtRecordsConflictError("report_on_file_awaits_review");
        }

        yield* recordOjtAudits(
          [
            {
              action: "narrative.draft_saved",
              actorId: input.actor.userId,
              actorRole: input.actor.role,
              targetType: "placement",
              targetId: input.placementId,
              outcome: "done",
              metadata: { documentId },
            },
          ],
          "submit_report"
        );

        return { documentId, fileName };
      })
    );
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
      yield* repository.readNarrativeReview({ ...input, lock: true });
      const progress = yield* readPlacementProgress(input);

      const outcome = yield* repository.submitNarrative({
        officialMinutes: progress.officialMinutes,
        actorId: input.actor.userId,
        documentId: input.documentId.trim(),
        placementId: input.placementId,
      });

      yield* recordOjtAudits(outcome.auditEvents, "submit_report");
      yield* queueOjtStudentNotices(outcome.noticeEvents, "submit_report");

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

    if (input.actor.role !== "adviser" && input.actor.role !== "student") {
      return yield* ojtRecordsForbiddenError("action_not_allowed");
    }

    const repository = yield* RecordsWorkflowRepository;

    return yield* repository.listNarratives({ actor: input.actor });
  }
);

interface ReviewScope {
  historyPage?: number;
  actor: Actor;
  placementId: string;
}

const reviewState = Effect.fn("ojt-records.reviewState")(function* reviewState(
  input: ReviewScope,
  lock: boolean
) {
  const repository = yield* RecordsWorkflowRepository;
  const state = yield* repository.readNarrativeReview({ ...input, lock });

  if (!state) {
    return yield* ojtRecordsNotFoundError("report");
  }

  const progress = yield* readPlacementProgress(input);
  const open = state.active && state.approvedAt === null;

  const canReceive =
    open &&
    progress.narrativeGate.open &&
    !state.returned &&
    (state.mode !== "required" || state.precheckedAt !== null) &&
    (!state.pending ||
      state.mode === "disabled" ||
      state.precheckedAt !== null);

  return {
    ...state,
    open,
    canReceive,
    canCheck:
      open &&
      state.precheckedAt === null &&
      state.pending &&
      state.mode !== "disabled" &&
      state.recordedAt === null,
  };
});

export const readNarrativeReview = Effect.fn("ojt-records.readNarrativeReview")(
  function* readNarrativeReview(input: ReviewScope) {
    return yield* reviewState(input, false);
  }
);

export const openNarrativeVersion = Effect.fn(
  "ojt-records.openNarrativeVersion"
)(function* openNarrativeVersion(input: ReviewScope & { documentId: string }) {
  const state = yield* readNarrativeReview(input);

  if (!state.files.some((file) => file.documentId === input.documentId)) {
    return yield* ojtRecordsNotFoundError("report");
  }

  return yield* openPrivateFile(input);
});

type ReviewCommand = ReviewScope & typeof narrativeReviewSchema.Type;

const requireDecision = Effect.fn("ojt-records.requireDecision")(
  function* requireDecision(input: ReviewCommand) {
    if (input.actor.role !== "adviser") {
      return yield* ojtRecordsForbiddenError("action_not_allowed");
    }

    yield* authorize({
      action: "decide",
      actor: input.actor,
      resource: "narrative_report",
      targetId: input.placementId,
      targetType: "placement",
    });

    if (
      (input.action === "return" || input.action === "revise") &&
      (!input.section.trim() || input.feedback.trim().length < 5)
    ) {
      return yield* ojtRecordsValidationError("reason_too_short", {
        field: "feedback",
      });
    }

    return true;
  }
);

const validPhysicalDecision = (
  action: ReviewCommand["action"],
  state: {
    needsRedelivery: boolean;
    canReceive: boolean;
    recordedAt: string | null;
    pending: boolean;
    precheckedAt: string | null;
    mode: string;
  }
) => {
  switch (action) {
    case "approve": {
      return state.canReceive && !state.needsRedelivery;
    }

    case "record": {
      return state.canReceive && state.recordedAt === null;
    }

    case "revise": {
      return state.recordedAt !== null;
    }

    case "return":
    case "accept": {
      return false;
    }

    case "disabled":
    case "optional":
    case "required": {
      return (
        state.recordedAt === null &&
        !state.pending &&
        state.precheckedAt === null &&
        state.mode !== action
      );
    }

    default: {
      return false;
    }
  }
};

export const reviewNarrative = Effect.fn("ojt-records.reviewNarrative")(
  function* reviewNarrative(input: ReviewCommand) {
    yield* requireDecision(input);

    return yield* inOjtRecordsTransaction(
      "save_report_decision",
      Effect.gen(function* reviewTransaction() {
        const state = yield* reviewState(input, true);
        const { action, actor, placementId } = input;

        const feedback = [
          input.section.trim(),
          input.feedback.trim(),
          input.comments.trim(),
        ]
          .filter(Boolean)
          .join(" · ");

        if (
          !state.open ||
          state.physicalRevision !== input.physicalRevision ||
          state.revision !== input.revision
        ) {
          return yield* ojtRecordsConflictError("report_holds_decision");
        }

        if (action === "return" || action === "accept") {
          if (
            state.precheckedAt !== null ||
            !state.pending ||
            state.submissionId === null ||
            state.recordedAt !== null ||
            (action === "accept" && !state.canCheck)
          ) {
            return yield* ojtRecordsConflictError("report_holds_decision");
          }

          yield* decideNarrativeReport({
            actor,
            submissionId: state.submissionId,
            decision: action,
            reason: feedback,
          });

          return { action, previousMode: state.mode };
        }

        if (!validPhysicalDecision(action, state)) {
          return yield* ojtRecordsConflictError("report_holds_decision");
        }

        const repository = yield* RecordsWorkflowRepository;

        const outcome = yield* repository.updateNarrativeReview({
          actor,
          placementId,
          feedback,
          revision: state.revision,
          action,
          now: yield* DateTime.nowAsDate,
        });

        yield* recordOjtAudits(
          [
            {
              action: `narrative.${action}`,
              actorId: actor.userId,
              actorRole: actor.role,
              metadata: { revision: state.revision },
              outcome: "done",
              targetId: placementId,
              targetType: "placement",
            },
          ],
          "save_report_decision"
        );
        yield* queueOjtStudentNotices(
          outcome.noticeEvents,
          "save_report_decision"
        );

        return { action, previousMode: state.mode };
      })
    );
  }
);
