import { authorize } from "@core/modules/identity/identity.public";
import { maxFileBytes } from "@core/modules/documents/documents.public";
import {
  buildRequirementDetail,
  buildRequirementsList,
  requirementDateKey,
  requirementFileProblem,
  requirementStatusLabels,
  type RequirementStatusKey,
} from "@core/modules/requirements/domain/requirements-view";
import type { Actor } from "@core/shared/actor";
import {
  conflictError,
  forbiddenError,
  notFoundError,
  validationError,
} from "@core/shared/errors";
import { DateTime, Effect, Option, Schema } from "effect";

import { discardRequirementUploadSchema } from "@core/modules/requirements/requirements.contract";
import { StudentRequirementsRepository } from "./ports/requirements-repository";

const studentOnly = (actor: Actor) =>
  actor.role === "student"
    ? Effect.void
    : Effect.fail(
        forbiddenError("The requirements belong to the student account.")
      );

const uploadBlockedMessage = (statusKey: RequirementStatusKey) => {
  if (statusKey === "approved") {
    return "Approved files cannot be replaced. Request a correction through Help and requests.";
  }

  if (statusKey === "rejected") {
    return "Rejected files cannot be replaced. Request a correction through Help and requests.";
  }

  if (statusKey === "submitted") {
    return "This file is already submitted for adviser review.";
  }

  if (statusKey === "under_review") {
    return "This file is under adviser review. Wait for the review decision.";
  }

  if (statusKey === "superseded") {
    return "This requirement was superseded.";
  }

  if (statusKey === "waived") {
    return "This requirement was waived.";
  }

  return "This requirement is not open for a new file.";
};

const submitBlockedMessage = (input: {
  replacementReady: boolean;
  statusKey: RequirementStatusKey;
}) => {
  if (input.statusKey === "needs_revision" && !input.replacementReady) {
    return validationError(
      "Upload the corrected file before you submit the revision."
    );
  }

  if (input.statusKey === "missing") {
    return validationError(
      "Upload a file before you submit this requirement."
    );
  }

  if (input.statusKey === "rejected") {
    return conflictError(
      "Rejected files cannot be submitted. Request a correction through Help and requests."
    );
  }

  if (input.statusKey === "approved") {
    return conflictError("This requirement is already approved.");
  }

  if (
    input.statusKey === "submitted" ||
    input.statusKey === "under_review"
  ) {
    return conflictError(
      "This requirement is already submitted for adviser review."
    );
  }

  if (input.statusKey === "superseded") {
    return conflictError("This requirement was superseded.");
  }

  if (input.statusKey === "waived") {
    return conflictError("This requirement was waived.");
  }

  return conflictError("This requirement cannot be submitted now.");
};

const removeBlockedMessage = (statusKey: RequirementStatusKey) => {
  if (statusKey === "missing") {
    return conflictError("There is no draft to remove.");
  }

  if (statusKey === "needs_revision") {
    return conflictError(
      "Only the corrected file uploaded after the review can be removed."
    );
  }

  if (statusKey === "approved") {
    return conflictError(
      "Approved files cannot be removed. Request a correction through Help and requests."
    );
  }

  if (statusKey === "rejected") {
    return conflictError("Rejected files cannot be removed.");
  }

  if (statusKey === "submitted" || statusKey === "under_review") {
    return conflictError(
      "Submitted files cannot be removed while waiting for review."
    );
  }

  if (statusKey === "superseded") {
    return conflictError("This requirement was superseded.");
  }

  if (statusKey === "waived") {
    return conflictError("This requirement was waived.");
  }

  return conflictError(
    "Only a draft or a corrected replacement can be removed."
  );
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
  yield* authorize({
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
    return yield* notFoundError("Requirement not found.");
  }

  if (documentId.length === 0) {
    return yield* validationError(
      "Choose the file again. We could not find your upload."
    );
  }

  const notes = (input.notes ?? "").trim();

  if (notes.length > 1000) {
    return yield* validationError(
      "Keep the submission notes to 1000 characters or fewer."
    );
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
    return yield* notFoundError("Requirement not found.");
  }

  if (detail.placement === null) {
    return yield* conflictError(
      detail.lockedReason ?? "Requirements open after placement confirmation."
    );
  }

  if (detail.locked) {
    return yield* conflictError(
      detail.lockedReason ?? "This requirement is not open for changes."
    );
  }

  if (!detail.canUpload) {
    return yield* conflictError(uploadBlockedMessage(detail.statusKey));
  }

  const file = yield* repository.readUploadFile({ fileSlug: documentId });

  if (file === null) {
    return yield* validationError(
      "Choose the file again. We could not find your upload."
    );
  }

  if (file.uploadedById !== input.actor.userId) {
    return yield* forbiddenError("You can only use a file you uploaded.");
  }

  const fileProblem = requirementFileProblem({
    acceptedMimeTypes: detail.acceptedMimeTypes,
    allowedFormatsLabel: detail.allowedFormatsLabel,
    maxBytes: maxFileBytes,
    mimeType: file.mimeType,
    mode: "draft",
    scanStatus: file.scanStatus,
    sizeBytes: file.sizeBytes,
  });

  if (fileProblem !== null) {
    return yield* validationError(fileProblem);
  }

  const saved = yield* repository.saveDraft({
    actorId: input.actor.userId,
    actorRole: input.actor.role,
    fileSlug: file.slug,
    notes: notes.length > 0 ? notes : null,
    now,
    placementSlug: detail.placement.slug,
    requirementSlug: detail.slug,
  });
  const statusKey: RequirementStatusKey =
    detail.statusKey === "needs_revision" ? "needs_revision" : "draft";

  return {
    fileName: saved.fileName,
    slug: detail.slug,
    statusKey,
    statusLabel: requirementStatusLabels[statusKey],
    versionNo: saved.versionNo,
  };
});

export const submitRequirement = Effect.fn("requirements.submitRequirement")(
  function* submitRequirement(input: {
    actor: Actor;
    now?: Date;
    requirementSlug: string;
  }) {
    yield* authorize({
      action: "upload",
      actor: input.actor,
      resource: "document",
      targetType: "document",
    });
    yield* studentOnly(input.actor);

    const requirementSlug = input.requirementSlug.trim();

    if (requirementSlug.length === 0) {
      return yield* notFoundError("Requirement not found.");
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
      return yield* notFoundError("Requirement not found.");
    }

    if (detail.placement === null) {
      return yield* conflictError(
        detail.lockedReason ?? "Requirements open after placement confirmation."
      );
    }

    if (detail.locked) {
      return yield* conflictError(
        detail.lockedReason ?? "This requirement is not open for changes."
      );
    }

    if (!detail.canSubmit) {
      return yield* submitBlockedMessage({
        replacementReady: detail.replacementReady,
        statusKey: detail.statusKey,
      });
    }

    const submitted = yield* repository.submitRequirement({
      actorId: input.actor.userId,
      actorRole: input.actor.role,
      now,
      placementSlug: detail.placement.slug,
      requirementSlug: detail.slug,
    });

    return {
      fileName: submitted.fileName,
      isRevision: detail.statusKey === "needs_revision",
      slug: detail.slug,
      statusLabel: requirementStatusLabels.submitted,
      submittedAt: now.toISOString(),
      versionNo: submitted.versionNo,
    };
  }
);

export const submitRequirementFolder = Effect.fn(
  "requirements.submitRequirementFolder"
)(function* submitRequirementFolder(input: { actor: Actor; now?: Date }) {
  yield* authorize({
    action: "upload",
    actor: input.actor,
    resource: "document",
    targetType: "document",
  });
  yield* studentOnly(input.actor);

  const repository = yield* StudentRequirementsRepository;
  const now = input.now ?? (yield* DateTime.nowAsDate);
  const facts = yield* repository.readStudentRequirements({
    userId: input.actor.userId,
  });
  const view = buildRequirementsList({
    facts,
    today: requirementDateKey(now),
  });

  if (view.placement === null) {
    return yield* conflictError(
      view.initialFolder.blockedReasons[0] ??
        "Confirm your placement before submitting the initial folder."
    );
  }

  if (
    view.placement.status === "completed" ||
    view.placement.status === "cancelled" ||
    view.placement.status === "terminated"
  ) {
    return yield* conflictError(
      "This placement is closed. Records are read-only."
    );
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
      return yield* conflictError(
        "The initial folder was already submitted. Reload the page to see the current status."
      );
    }

    return yield* validationError(
      folder.blockedReasons.join(" ") ||
        "The initial folder is not ready to submit."
    );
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
    return yield* validationError(
      "All three initial documents are already submitted or approved."
    );
  }

  const submitted = yield* repository.submitFolder({
    actorId: input.actor.userId,
    actorRole: input.actor.role,
    items: toSubmit,
    now,
    placementSlug: view.placement.slug,
  });

  if (submitted.submitted.length === 0) {
    return yield* conflictError(
      "The initial folder was already submitted. Reload the page to see the current status."
    );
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
  yield* authorize({
    action: "upload",
    actor: input.actor,
    resource: "document",
    targetId: input.documentId,
    targetType: "document",
  });
  yield* studentOnly(input.actor);

  const parsed = Schema.decodeUnknownOption(discardRequirementUploadSchema)({
    documentId: input.documentId.trim(),
    requirementSlug: input.requirementSlug.trim(),
  });

  if (Option.isNone(parsed)) {
    return yield* validationError(
      "Choose the uploaded file again. We could not find your upload."
    );
  }

  const repository = yield* StudentRequirementsRepository;
  const result = yield* repository.discardUpload({
    actorId: input.actor.userId,
    fileSlug: parsed.value.documentId,
    requirementSlug: parsed.value.requirementSlug,
  });

  return { removed: result.removed } satisfies DiscardRequirementUploadResult;
});

export const removeRequirementDraft = Effect.fn(
  "requirements.removeRequirementDraft"
)(function* removeRequirementDraft(input: {
  actor: Actor;
  now?: Date;
  requirementSlug: string;
}) {
  yield* authorize({
    action: "upload",
    actor: input.actor,
    resource: "document",
    targetType: "document",
  });
  yield* studentOnly(input.actor);

  const requirementSlug = input.requirementSlug.trim();

  if (requirementSlug.length === 0) {
    return yield* notFoundError("Requirement not found.");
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
    return yield* notFoundError("Requirement not found.");
  }

  if (detail.placement === null) {
    return yield* conflictError(
      detail.lockedReason ?? "Requirements open after placement confirmation."
    );
  }

  if (detail.locked) {
    return yield* conflictError(
      detail.lockedReason ?? "This requirement is not open for changes."
    );
  }

  if (!detail.canRemove) {
    return yield* removeBlockedMessage(detail.statusKey);
  }

  const removed = yield* repository.removeDraft({
    actorId: input.actor.userId,
    actorRole: input.actor.role,
    now,
    placementSlug: detail.placement.slug,
    requirementSlug: detail.slug,
  });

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
  yield* authorize({
    action: "download",
    actor: input.actor,
    resource: "document",
    targetType: "document",
  });
  yield* studentOnly(input.actor);

  if (!Number.isInteger(input.versionNo) || input.versionNo < 1) {
    return yield* validationError("Choose a valid template version.");
  }

  const requirementSlug = input.requirementSlug.trim();

  if (requirementSlug.length === 0) {
    return yield* notFoundError("Template not found.");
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
    return yield* notFoundError("Template not found.");
  }

  if (detail.templateLocked) {
    return yield* conflictError(
      "The evaluation form opens after approved hours reach the target."
    );
  }

  const template = yield* repository.findRequirementTemplate({
    requirementSlug: detail.slug,
    versionNo: input.versionNo,
  });

  if (template === null) {
    return yield* notFoundError("Template not found.");
  }

  if (template.scanStatus !== "clean") {
    return yield* conflictError("The template file is not ready.");
  }

  return {
    fileName: template.fileName,
    requirementSlug: template.requirementSlug,
    storageKey: template.storageKey,
    versionNo: template.versionNo,
  };
});
