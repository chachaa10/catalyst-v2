import { reconcilePlacementCreditRelease } from "@core/modules/ojt-records/ojt-records.public";
import type { RequirementSubmissionMode } from "@core/modules/requirements/domain/requirements-view";
import {
  buildRequirementsList,
  requirementDateKey,
} from "@core/modules/requirements/domain/requirements-view";
import type { Actor } from "@core/shared/actor";
import { DateTime, Effect } from "effect";

import { authorizeRequirements } from "./authorize";
import { StudentRequirementsRepository } from "./ports/requirements-repository";
import {
  queueRequirementNotices,
  recordRequirementAudits,
} from "./requirement-events";
import {
  requirementsForbiddenError,
  requirementsValidationError,
} from "./requirements-errors";
import { inRequirementsTransaction } from "./transaction";

const validModes: readonly RequirementSubmissionMode[] = [
  "physical",
  "digital",
  "both",
  "either",
];

export const configureRequirementSubmissionMode = Effect.fn(
  "requirements.configureRequirementSubmissionMode"
)(function* configureRequirementSubmissionMode(input: {
  actor: Actor;
  mode: string;
  now?: Date;
  requirementSlug: string;
}) {
  yield* authorizeRequirements({
    action: "review",
    actor: input.actor,
    resource: "document",
    targetId: input.requirementSlug,
    targetType: "requirement",
  });

  if (input.actor.role !== "adviser") {
    return yield* requirementsForbiddenError("action_not_allowed");
  }

  const mode = validModes.find((candidate) => candidate === input.mode);

  if (mode === undefined) {
    return yield* requirementsValidationError("submission_mode_invalid");
  }

  const repository = yield* StudentRequirementsRepository;
  const now = input.now ?? (yield* DateTime.nowAsDate);

  return yield* inRequirementsTransaction(
    "save_draft",
    Effect.gen(function* configureRequirementModeEffect() {
      const outcome = yield* repository.updateRequirementMode({
        actorId: input.actor.userId,
        actorRole: input.actor.role,
        mode,
        now,
        requirementSlug: input.requirementSlug.trim(),
      });

      yield* recordRequirementAudits(outcome.auditEvents, "save_draft");

      return { mode: outcome.mode, requirementSlug: outcome.requirementSlug };
    })
  );
});

export const recordRequirementPhysicalReceipt = Effect.fn(
  "requirements.recordRequirementPhysicalReceipt"
)(function* recordRequirementPhysicalReceipt(input: {
  actor: Actor;
  note?: string | null;
  now?: Date;
  placementSlug: string;
  requirementSlug: string;
}) {
  yield* authorizeRequirements({
    action: "review",
    actor: input.actor,
    resource: "document",
    targetId: input.placementSlug,
    targetType: "document_submission",
  });

  if (input.actor.role !== "adviser") {
    return yield* requirementsForbiddenError("action_not_allowed");
  }

  const repository = yield* StudentRequirementsRepository;
  const now = input.now ?? (yield* DateTime.nowAsDate);
  const note = input.note?.trim() ?? "";

  return yield* inRequirementsTransaction(
    "submit_requirement",
    Effect.gen(function* receiptEffect() {
      const outcome = yield* repository.recordPhysicalReceipt({
        actorId: input.actor.userId,
        actorRole: input.actor.role,
        note: note.length > 0 ? note : null,
        now,
        placementSlug: input.placementSlug,
        requirementSlug: input.requirementSlug,
      });

      yield* recordRequirementAudits(outcome.auditEvents, "submit_requirement");
      yield* queueRequirementNotices(
        [
          {
            recipient: {
              email: outcome.studentEmail,
              userId: outcome.studentId,
            },
            relatedId: outcome.submissionSlug,
            relatedType: "document_submission",
            template: "student_requirement_receipt_recorded",
            variables: {
              requirementName: outcome.requirementName,
              status: outcome.status,
            },
          },
        ],
        "submit_requirement"
      );
      yield* reconcilePlacementCreditRelease({
        actor: input.actor,
        placementId: input.placementSlug,
      }).pipe(Effect.ignore);

      return {
        physicalReceivedAt: outcome.physicalReceivedAt,
        status: outcome.status,
        submissionSlug: outcome.submissionSlug,
      };
    })
  );
});

export const reviewRequirementSubmission = Effect.fn(
  "requirements.reviewRequirementSubmission"
)(function* reviewRequirementSubmission(input: {
  actor: Actor;
  decision: "approve" | "return";
  now?: Date;
  placementSlug: string;
  reason?: string | null;
  requirementSlug: string;
}) {
  yield* authorizeRequirements({
    action: "review",
    actor: input.actor,
    resource: "document",
    targetId: input.placementSlug,
    targetType: "document_submission",
  });

  if (input.actor.role !== "adviser") {
    return yield* requirementsForbiddenError("action_not_allowed");
  }

  const reason = input.reason?.trim() ?? "";

  if (input.decision === "return" && reason.length < 5) {
    return yield* requirementsValidationError("review_reason_too_short");
  }

  const repository = yield* StudentRequirementsRepository;
  const now = input.now ?? (yield* DateTime.nowAsDate);

  return yield* inRequirementsTransaction(
    "submit_requirement",
    Effect.gen(function* reviewEffect() {
      const outcome = yield* repository.reviewRequirement({
        actorId: input.actor.userId,
        actorRole: input.actor.role,
        decision: input.decision,
        now,
        placementSlug: input.placementSlug,
        reason,
        requirementSlug: input.requirementSlug,
      });

      yield* recordRequirementAudits(outcome.auditEvents, "submit_requirement");
      yield* queueRequirementNotices(
        [
          input.decision === "return"
            ? {
                recipient: {
                  email: outcome.studentEmail,
                  userId: outcome.studentId,
                },
                relatedId: outcome.submissionSlug,
                relatedType: "document_submission",
                template: "student_requirement_returned",
                variables: {
                  reason,
                  requirementName: outcome.requirementName,
                },
              }
            : {
                recipient: {
                  email: outcome.studentEmail,
                  userId: outcome.studentId,
                },
                relatedId: outcome.submissionSlug,
                relatedType: "document_submission",
                template: "student_requirement_reviewed",
                variables: {
                  requirementName: outcome.requirementName,
                  status: outcome.status,
                },
              },
        ],
        "submit_requirement"
      );
      yield* reconcilePlacementCreditRelease({
        actor: input.actor,
        placementId: input.placementSlug,
      }).pipe(Effect.ignore);

      return { status: outcome.status, submissionSlug: outcome.submissionSlug };
    })
  );
});

export const listAdviserRequirements = Effect.fn(
  "requirements.listAdviserRequirements"
)(function* listAdviserRequirements(input: {
  actor: Actor;
  now?: Date;
  placementSlug: string;
}) {
  yield* authorizeRequirements({
    action: "read",
    actor: input.actor,
    resource: "document",
    targetId: input.placementSlug,
    targetType: "placement",
  });

  if (input.actor.role !== "adviser") {
    return yield* requirementsForbiddenError("action_not_allowed");
  }

  const repository = yield* StudentRequirementsRepository;

  const context = yield* repository.readAdviserRequirements({
    actorId: input.actor.userId,
    placementSlug: input.placementSlug,
  });

  if (context === null) {
    return null;
  }

  const now = input.now ?? (yield* DateTime.nowAsDate);

  return {
    placement: context.placement,
    view: buildRequirementsList({
      facts: context.facts,
      today: requirementDateKey(now),
    }),
  };
});
