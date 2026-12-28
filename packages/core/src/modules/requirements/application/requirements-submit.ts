import { maxFileBytes } from "@core/modules/documents/documents.public";
import {
  buildRequirementDetail,
  buildRequirementsList,
  deriveRequirementHours,
  requirementDateKey,
  requirementFileProblemFacts,
  requirementStatusLabels,
} from "@core/modules/requirements/domain/requirements-view";
import type {
  RequirementDetailView,
  RequirementHoursView,
  RequirementStatusKey,
} from "@core/modules/requirements/domain/requirements-view";
import { discardRequirementUploadSchema } from "@core/modules/requirements/requirements.contract";
import type { Actor } from "@core/shared/actor";
import { DateTime, Effect, Option, Schema } from "effect";

import { authorizeRequirements } from "./authorize";
import { withPlacementCredit } from "./placement-credit";
import { StudentRequirementsRepository } from "./ports/requirements-repository";
import { recordRequirementAudits } from "./requirement-events";
import type {
  RequirementsDatabaseReason,
  RequirementsError,
} from "./requirements-errors";
import {
  requirementsConflictError,
  requirementsDatabaseError,
  requirementsForbiddenError,
  requirementsNotFoundError,
  requirementsValidationError,
} from "./requirements-errors";
import { inRequirementsTransaction } from "./transaction";

const runRequirementTransaction = <A, R>(
  reason: RequirementsDatabaseReason,
  effect: Effect.Effect<A, RequirementsError, R>
) =>
  Effect.filterOrFail(
    inRequirementsTransaction(reason, effect),
    (value): value is A => value !== undefined,
    () => requirementsDatabaseError(reason)
  );

const studentOnly = (actor: Actor) =>
  actor.role === "student"
    ? Effect.void
    : Effect.fail(requirementsForbiddenError("student_account_only"));

const isClosedPlacement = (status: string) =>
  status === "completed" || status === "cancelled" || status === "terminated";

const lockedError = (
  detail: RequirementDetailView,
  hours: RequirementHoursView
) => {
  if (detail.placement === null) {
    return requirementsConflictError("placement_required");
  }

  if (isClosedPlacement(detail.placement.status)) {
    return requirementsConflictError("placement_closed");
  }

  if (detail.statusKey === "superseded") {
    return requirementsConflictError("requirement_superseded");
  }

  if (detail.statusKey === "waived") {
    return requirementsConflictError("requirement_waived");
  }

  if (detail.statusKey === "not_yet_available") {
    const targetMinutes =
      detail.lockedReason?.facts.targetMinutes ?? hours.targetMinutes;

    if (targetMinutes === null) {
      return requirementsConflictError("hours_target_missing");
    }

    return requirementsConflictError("hours_gate_locked", {
      approvedMinutes:
        detail.lockedReason?.facts.officialMinutes ?? hours.officialMinutes,
      targetMinutes,
    });
  }

  return requirementsConflictError("requirement_locked");
};

const fileProblemError = (
  input: Parameters<typeof requirementFileProblemFacts>[0]
) => {
  const problem = requirementFileProblemFacts(input);

  if (problem === null) {
    return null;
  }

  return requirementsValidationError(problem.kind, {
    allowedFormatsLabel: problem.allowedFormatsLabel,
    fileProblem: problem.kind,
  });
};

const uploadBlockedError = (statusKey: RequirementStatusKey) => {
  if (statusKey === "approved") {
    return requirementsConflictError("approved_cannot_replace");
  }

  if (statusKey === "rejected") {
    return requirementsConflictError("rejected_cannot_replace");
  }

  if (statusKey === "submitted") {
    return requirementsConflictError("file_already_submitted");
  }

  if (statusKey === "under_review") {
    return requirementsConflictError("file_under_review");
  }

  if (statusKey === "superseded") {
    return requirementsConflictError("requirement_superseded");
  }

  if (statusKey === "waived") {
    return requirementsConflictError("requirement_waived");
  }

  return requirementsConflictError("file_not_open");
};

const submitBlockedError = (input: {
  replacementReady: boolean;
  statusKey: RequirementStatusKey;
}) => {
  if (input.statusKey === "needs_revision" && !input.replacementReady) {
    return requirementsValidationError("revision_file_required");
  }

  if (input.statusKey === "missing") {
    return requirementsValidationError("draft_file_required");
  }

  if (input.statusKey === "rejected") {
    return requirementsConflictError("submit_rejected_file");
  }

  if (input.statusKey === "approved") {
    return requirementsConflictError("already_approved");
  }

  if (input.statusKey === "submitted" || input.statusKey === "under_review") {
    return requirementsConflictError("already_submitted_review");
  }

  if (input.statusKey === "superseded") {
    return requirementsConflictError("requirement_superseded");
  }

  if (input.statusKey === "waived") {
    return requirementsConflictError("requirement_waived");
  }

  return requirementsConflictError("submit_not_allowed_status");
};

const removeBlockedError = (statusKey: RequirementStatusKey) => {
  if (statusKey === "missing") {
    return requirementsConflictError("no_draft");
  }

  if (statusKey === "needs_revision") {
    return requirementsConflictError("revision_file_only_removable");
  }

  if (statusKey === "approved") {
    return requirementsConflictError("approved_cannot_remove");
  }

  if (statusKey === "rejected") {
    return requirementsConflictError("rejected_cannot_remove");
  }

  if (statusKey === "submitted" || statusKey === "under_review") {
    return requirementsConflictError("submitted_cannot_remove");
  }

  if (statusKey === "superseded") {
    return requirementsConflictError("requirement_superseded");
  }

  if (statusKey === "waived") {
    return requirementsConflictError("requirement_waived");
  }

  return requirementsConflictError("remove_not_allowed");
};

export const saveRequirementDraft = Effect.fn(
  "requirements.saveRequirementDraft"
)(function* saveRequirementDraft(input: {
  actor: Actor;
  documentId: string;
  notes?: string | null | undefined;
  now?: Date;
  requirementSlug: string;
}) {
  yield* authorizeRequirements({
    action: "upload",
    actor: input.actor,
    resource: "document",
    targetId: input.documentId,
    targetType: "document",
  });
  yield* studentOnly(input.actor);

  const requirementSlug = input.requirementSlug.trim();
  const documentId = input.documentId.trim();

  if (requirementSlug.length === 0) {
    return yield* requirementsNotFoundError("requirement");
  }

  if (documentId.length === 0) {
    return yield* requirementsValidationError("choose_file_again");
  }

  const notes = (input.notes ?? "").trim();

  if (notes.length > 1000) {
    return yield* requirementsValidationError("notes_too_long", {
      field: "notes",
    });
  }

  const repository = yield* StudentRequirementsRepository;
  const now = input.now ?? (yield* DateTime.nowAsDate);

  const facts = yield* withPlacementCredit(
    input.actor,
    yield* repository.readStudentRequirements({
      userId: input.actor.userId,
    })
  );

  const detail = buildRequirementDetail({
    facts,
    requirementSlug,
    today: requirementDateKey(now),
  });

  if (detail === null) {
    return yield* requirementsNotFoundError("requirement");
  }

  const hours = deriveRequirementHours(facts.placement);

  if (detail.placement === null) {
    return yield* lockedError(detail, hours);
  }

  if (detail.locked) {
    return yield* lockedError(detail, hours);
  }

  if (!detail.canUpload) {
    return yield* uploadBlockedError(detail.statusKey);
  }

  const file = yield* repository.readUploadFile({ fileSlug: documentId });

  if (file === null) {
    return yield* requirementsValidationError("choose_file_again");
  }

  if (file.uploadedById !== input.actor.userId) {
    return yield* requirementsForbiddenError("file_not_owned");
  }

  const fileProblem = fileProblemError({
    acceptedMimeTypes: detail.acceptedMimeTypes,
    allowedFormatsLabel: detail.allowedFormatsLabel,
    maxBytes: maxFileBytes,
    mimeType: file.mimeType,
    mode: "draft",
    scanStatus: file.scanStatus,
    sizeBytes: file.sizeBytes,
  });

  if (fileProblem !== null) {
    return yield* fileProblem;
  }

  const placementSlug = detail.placement.slug;

  const saved = yield* runRequirementTransaction(
    "save_draft",
    Effect.gen(function* saveDraftTransaction() {
      const outcome = yield* repository.saveDraft({
        actorId: input.actor.userId,
        actorRole: input.actor.role,
        fileSlug: file.slug,
        notes: notes.length > 0 ? notes : null,
        now,
        placementSlug,
        requirementSlug: detail.slug,
      });

      yield* recordRequirementAudits(outcome.auditEvents, "save_draft");

      return outcome;
    })
  );

  const statusKey: RequirementStatusKey =
    detail.statusKey === "needs_revision" ? "needs_revision" : "draft";

  const savedResult = {
    fileName: saved.fileName,
    slug: detail.slug,
    statusKey,
    statusLabel: requirementStatusLabels[statusKey],
    versionNo: saved.versionNo,
  };

  if (saved.requirementTemplateId === null) {
    return savedResult;
  }

  return {
    ...savedResult,
    requirementTemplateId: saved.requirementTemplateId,
    templateVersionNo: saved.templateVersionNo,
  };
});

export const submitRequirement = Effect.fn("requirements.submitRequirement")(
  function* submitRequirement(input: {
    actor: Actor;
    now?: Date;
    requirementSlug: string;
  }) {
    yield* authorizeRequirements({
      action: "upload",
      actor: input.actor,
      resource: "document",
      targetType: "document",
    });
    yield* studentOnly(input.actor);

    const requirementSlug = input.requirementSlug.trim();

    if (requirementSlug.length === 0) {
      return yield* requirementsNotFoundError("requirement");
    }

    const repository = yield* StudentRequirementsRepository;
    const now = input.now ?? (yield* DateTime.nowAsDate);

    const facts = yield* repository.readStudentRequirements({
      userId: input.actor.userId,
    });

    const detail = buildRequirementDetail({
      facts,
      requirementSlug,
      today: requirementDateKey(now),
    });

    if (detail === null) {
      return yield* requirementsNotFoundError("requirement");
    }

    const hours = deriveRequirementHours(facts.placement);

    if (detail.placement === null) {
      return yield* lockedError(detail, hours);
    }

    if (detail.locked) {
      return yield* lockedError(detail, hours);
    }

    if (!detail.canSubmit) {
      return yield* submitBlockedError({
        replacementReady: detail.replacementReady,
        statusKey: detail.statusKey,
      });
    }

    const placementSlug = detail.placement.slug;

    const submitted = yield* runRequirementTransaction(
      "submit_requirement",
      Effect.gen(function* submitRequirementTransaction() {
        const outcome = yield* repository.submitRequirement({
          actorId: input.actor.userId,
          actorRole: input.actor.role,
          now,
          placementSlug,
          requirementSlug: detail.slug,
        });

        yield* recordRequirementAudits(
          outcome.auditEvents,
          "submit_requirement"
        );

        return outcome;
      })
    );

    const submittedResult = {
      fileName: submitted.fileName,
      isRevision: detail.statusKey === "needs_revision",
      slug: detail.slug,
      statusLabel: requirementStatusLabels.submitted,
      submittedAt: now.toISOString(),
      versionNo: submitted.versionNo,
    };

    if (submitted.requirementTemplateId === null) {
      return submittedResult;
    }

    return {
      ...submittedResult,
      requirementTemplateId: submitted.requirementTemplateId,
      templateVersionNo: submitted.templateVersionNo,
    };
  }
);

export const submitRequirementFolder = Effect.fn(
  "requirements.submitRequirementFolder"
)(function* submitRequirementFolder(input: { actor: Actor; now?: Date }) {
  yield* authorizeRequirements({
    action: "upload",
    actor: input.actor,
    resource: "document",
    targetType: "document",
  });
  yield* studentOnly(input.actor);

  const repository = yield* StudentRequirementsRepository;
  const now = input.now ?? (yield* DateTime.nowAsDate);

  const facts = yield* withPlacementCredit(
    input.actor,
    yield* repository.readStudentRequirements({
      userId: input.actor.userId,
    })
  );

  const view = buildRequirementsList({
    facts,
    today: requirementDateKey(now),
  });

  if (view.placement === null) {
    return yield* requirementsConflictError("folder_placement_required");
  }

  if (isClosedPlacement(view.placement.status)) {
    return yield* requirementsConflictError("placement_closed");
  }

  const folder = view.initialFolder;

  if (!folder.canSubmitFolder) {
    const alreadySubmitted = folder.items.every(
      (item) =>
        item.requirementSlug !== null &&
        (item.statusKey === "submitted" ||
          item.statusKey === "under_review" ||
          item.statusKey === "approved")
    );

    if (alreadySubmitted) {
      return yield* requirementsConflictError("folder_already_submitted");
    }

    return yield* requirementsValidationError("folder_not_ready", {
      reasons:
        folder.blockedReasons.length > 0 ? folder.blockedReasons : undefined,
    });
  }

  const toSubmit = folder.items.flatMap((item) => {
    const needsSubmit =
      item.statusKey === "draft" ||
      (item.statusKey === "needs_revision" && item.replacementReady);

    return item.requirementSlug !== null && needsSubmit
      ? [{ label: item.label, requirementSlug: item.requirementSlug }]
      : [];
  });

  const retainedApproved = folder.items.flatMap((item) => {
    const retained =
      item.statusKey === "approved" ||
      item.statusKey === "submitted" ||
      item.statusKey === "under_review";

    return item.requirementSlug !== null && retained ? [item.label] : [];
  });

  if (toSubmit.length === 0) {
    return yield* requirementsValidationError("folder_nothing_to_submit");
  }

  const folderPlacementSlug = view.placement.slug;

  const submitted = yield* runRequirementTransaction(
    "submit_folder",
    Effect.gen(function* submitFolderTransaction() {
      const outcome = yield* repository.submitFolder({
        actorId: input.actor.userId,
        actorRole: input.actor.role,
        items: toSubmit,
        now,
        placementSlug: folderPlacementSlug,
      });

      yield* recordRequirementAudits(outcome.auditEvents, "submit_folder");

      return outcome;
    })
  );

  if (submitted.submitted.length === 0) {
    return yield* requirementsConflictError("folder_already_submitted");
  }

  return {
    retainedApproved,
    submitted: submitted.submitted.map((row) => ({
      label: row.label,
      slug: row.requirementSlug,
    })),
  };
});

export interface DiscardRequirementUploadResult {
  removed: boolean;
}

export const discardRequirementUpload = Effect.fn(
  "requirements.discardRequirementUpload"
)(function* discardRequirementUpload(input: {
  actor: Actor;
  documentId: string;
  requirementSlug: string;
}) {
  yield* authorizeRequirements({
    action: "upload",
    actor: input.actor,
    resource: "document",
    targetId: input.documentId,
    targetType: "document",
  });
  yield* studentOnly(input.actor);

  const parsed = Schema.decodeOption(discardRequirementUploadSchema)({
    documentId: input.documentId.trim(),
    requirementSlug: input.requirementSlug.trim(),
  });

  if (Option.isNone(parsed)) {
    return yield* requirementsValidationError("choose_uploaded_file_again");
  }

  const repository = yield* StudentRequirementsRepository;

  const result = yield* runRequirementTransaction(
    "discard_upload",
    repository.discardUpload({
      actorId: input.actor.userId,
      fileSlug: parsed.value.documentId,
      requirementSlug: parsed.value.requirementSlug,
    })
  );

  return { removed: result.removed } satisfies DiscardRequirementUploadResult;
});

export const removeRequirementDraft = Effect.fn(
  "requirements.removeRequirementDraft"
)(function* removeRequirementDraft(input: {
  actor: Actor;
  now?: Date;
  requirementSlug: string;
}) {
  yield* authorizeRequirements({
    action: "upload",
    actor: input.actor,
    resource: "document",
    targetType: "document",
  });
  yield* studentOnly(input.actor);

  const requirementSlug = input.requirementSlug.trim();

  if (requirementSlug.length === 0) {
    return yield* requirementsNotFoundError("requirement");
  }

  const repository = yield* StudentRequirementsRepository;
  const now = input.now ?? (yield* DateTime.nowAsDate);

  const facts = yield* withPlacementCredit(
    input.actor,
    yield* repository.readStudentRequirements({
      userId: input.actor.userId,
    })
  );

  const detail = buildRequirementDetail({
    facts,
    requirementSlug,
    today: requirementDateKey(now),
  });

  if (detail === null) {
    return yield* requirementsNotFoundError("requirement");
  }

  const hours = deriveRequirementHours(facts.placement);

  if (detail.placement === null) {
    return yield* lockedError(detail, hours);
  }

  if (detail.locked) {
    return yield* lockedError(detail, hours);
  }

  if (!detail.canRemove) {
    return yield* removeBlockedError(detail.statusKey);
  }

  const placementSlug = detail.placement.slug;

  const removed = yield* runRequirementTransaction(
    "remove_draft",
    Effect.gen(function* removeDraftTransaction() {
      const outcome = yield* repository.removeDraft({
        actorId: input.actor.userId,
        actorRole: input.actor.role,
        now,
        placementSlug,
        requirementSlug: detail.slug,
      });

      yield* recordRequirementAudits(outcome.auditEvents, "remove_draft");

      return outcome;
    })
  );

  return {
    fileName: removed.fileName,
    mode: removed.mode,
    removed: true,
    requirementName: detail.name,
    requirementSlug: removed.requirementSlug,
    statusLabel:
      removed.mode === "submission"
        ? requirementStatusLabels.missing
        : requirementStatusLabels.needs_revision,
  };
});

export const openRequirementTemplate = Effect.fn(
  "requirements.openRequirementTemplate"
)(function* openRequirementTemplate(input: {
  actor: Actor;
  now?: Date;
  requirementSlug: string;
  versionNo: number;
}) {
  yield* authorizeRequirements({
    action: "download",
    actor: input.actor,
    resource: "document",
    targetType: "document",
  });
  yield* studentOnly(input.actor);

  if (!Number.isInteger(input.versionNo) || input.versionNo < 1) {
    return yield* requirementsValidationError("template_version_invalid", {
      field: "version",
    });
  }

  const requirementSlug = input.requirementSlug.trim();

  if (requirementSlug.length === 0) {
    return yield* requirementsNotFoundError("template");
  }

  const repository = yield* StudentRequirementsRepository;
  const now = input.now ?? (yield* DateTime.nowAsDate);

  const facts = yield* withPlacementCredit(
    input.actor,
    yield* repository.readStudentRequirements({
      userId: input.actor.userId,
    })
  );

  const detail = buildRequirementDetail({
    facts,
    requirementSlug,
    today: requirementDateKey(now),
  });

  if (detail === null) {
    return yield* requirementsNotFoundError("template");
  }

  if (detail.templateLocked) {
    return yield* requirementsConflictError("template_locked");
  }

  const template = yield* repository.findRequirementTemplate({
    requirementSlug: detail.slug,
    versionNo: input.versionNo,
  });

  if (template === null) {
    return yield* requirementsNotFoundError("template");
  }

  if (template.scanStatus !== "clean") {
    return yield* requirementsConflictError("template_not_ready");
  }

  return {
    fileName: template.fileName,
    requirementSlug: template.requirementSlug,
    storageKey: template.storageKey,
    versionNo: template.versionNo,
  };
});
