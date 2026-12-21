import type { Actor } from "@catalyst-v2/core/identity";
import {
  discardRequirementUpload,
  readStudentRequirement,
  removeRequirementDraft,
  requirementSlugFormSchema,
  saveRequirementDraft,
  saveRequirementDraftFormSchema,
  submitRequirement,
  submitRequirementFolder,
} from "@catalyst-v2/core/requirements";
import { conflictError } from "@catalyst-v2/core/shared/errors";
import { Effect, Schema } from "effect";

import { requirementDetailWithCopy } from "#lib/features/student/requirements/copy.ts";
import type {
  RequirementFolderSubmitResult,
  RequirementRemoveResult,
  RequirementSubmitResult,
  RequirementUploadResult,
} from "#lib/features/student/requirements/types.ts";
import { runServerEffect } from "#lib/server/effect-result.server.ts";
import { diagnose } from "#lib/server/error-message.server.ts";

import {
  removeRequirementStoredObject,
  storeRequirementUpload,
} from "./upload.server.ts";

export type RequirementActionName = "folder" | "remove" | "submit" | "upload";

export interface RequirementActionFailure {
  action: RequirementActionName;
  error: string;
  fieldErrors: Record<string, string>;
  ok: false;
  status: number;
}

export type RequirementActionOutcome<T> =
  | { ok: true; value: T }
  | RequirementActionFailure;

const textOf = (formData: FormData, name: string) => {
  const value = formData.get(name);

  return value instanceof File || value === null ? "" : value;
};

const failureOutcome = (cause: unknown, action: RequirementActionName) => {
  const failure = diagnose(cause);

  const status =
    failure.status !== undefined &&
    failure.status >= 400 &&
    failure.status < 600
      ? failure.status
      : 400;

  return {
    action,
    error: failure.message,
    fieldErrors: failure.fieldErrors ?? {},
    ok: false,
    status,
  } satisfies RequirementActionFailure;
};

const uploadBlockedMessage = (statusKey: string) => {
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

const allowedUploadError = (label: string) =>
  label === "PDF" ? "Upload a PDF file." : `Upload a ${label} file.`;

export const runRequirementUploadAction = async (
  actor: Actor,
  request: Request
) => {
  const formData = await request.formData();

  const decoded = await runServerEffect(
    Schema.decodeEffect(saveRequirementDraftFormSchema, {
      errors: "all",
    })({
      notes: textOf(formData, "notes"),
      requirementSlug: textOf(formData, "requirementSlug"),
    })
  );

  if (!decoded.ok) {
    return failureOutcome(decoded.error, "upload");
  }

  const detailResult = await runServerEffect(
    readStudentRequirement({
      actor,
      requirementSlug: decoded.value.requirementSlug,
    })
  );

  if (!detailResult.ok) {
    return failureOutcome(detailResult.error, "upload");
  }

  const detail = requirementDetailWithCopy(detailResult.value);

  if (detail.placement === null) {
    return failureOutcome(
      conflictError(
        detail.lockedReason ?? "Requirements open after placement confirmation."
      ),
      "upload"
    );
  }

  if (detail.locked) {
    return failureOutcome(
      conflictError(
        detail.lockedReason ?? "This requirement is not open for changes."
      ),
      "upload"
    );
  }

  if (!detail.canUpload) {
    return failureOutcome(
      conflictError(uploadBlockedMessage(detail.statusKey)),
      "upload"
    );
  }

  const fileEntry = formData.get("file");

  if (!(fileEntry instanceof File)) {
    const message =
      detail.allowedFormatsLabel === "PDF"
        ? "Choose a PDF file."
        : `Choose a ${detail.allowedFormatsLabel} file.`;

    return {
      action: "upload",
      error: message,
      fieldErrors: { file: message },
      ok: false,
      status: 400,
    } satisfies RequirementActionFailure;
  }

  const bytes = new Uint8Array(await fileEntry.arrayBuffer());

  const uploadResult = await runServerEffect(
    storeRequirementUpload({
      actor,
      allowedMimeTypes: detail.acceptedMimeTypes,
      bytes,
      fileName: fileEntry.name,
      mimeType: fileEntry.type,
      placementSlug: detail.placement.slug,
      sizeBytes: fileEntry.size,
      uploadError: allowedUploadError(detail.allowedFormatsLabel),
    })
  );

  if (!uploadResult.ok) {
    const failure = failureOutcome(uploadResult.error, "upload");

    if (Object.keys(failure.fieldErrors).length === 0) {
      return {
        ...failure,
        fieldErrors: { ...failure.fieldErrors, file: failure.error },
      } satisfies RequirementActionOutcome<RequirementUploadResult>;
    }

    return failure;
  }

  const saved = await runServerEffect(
    saveRequirementDraft({
      actor,
      documentId: uploadResult.value.documentId,
      notes: decoded.value.notes,
      requirementSlug: decoded.value.requirementSlug,
    })
  );

  if (!saved.ok) {
    await runServerEffect(
      discardRequirementUpload({
        actor,
        documentId: uploadResult.value.documentId,
        requirementSlug: decoded.value.requirementSlug,
      }).pipe(Effect.ignore)
    );
    await runServerEffect(
      removeRequirementStoredObject(uploadResult.value.storageKey)
    );

    const failure = failureOutcome(saved.error, "upload");

    if (Object.keys(failure.fieldErrors).length === 0) {
      return {
        ...failure,
        fieldErrors: { ...failure.fieldErrors, file: failure.error },
      } satisfies RequirementActionOutcome<RequirementUploadResult>;
    }

    return failure;
  }

  return {
    ok: true,
    value: saved.value,
  } satisfies RequirementActionOutcome<RequirementUploadResult>;
};

export const runRequirementSubmitAction = async (
  actor: Actor,
  request: Request
) => {
  const formData = await request.formData();

  const decoded = await runServerEffect(
    Schema.decodeEffect(requirementSlugFormSchema, {
      errors: "all",
    })({ requirementSlug: textOf(formData, "requirementSlug") })
  );

  if (!decoded.ok) {
    return failureOutcome(decoded.error, "submit");
  }

  const result = await runServerEffect(
    submitRequirement({
      actor,
      requirementSlug: decoded.value.requirementSlug,
    })
  );

  if (!result.ok) {
    return failureOutcome(result.error, "submit");
  }

  return {
    ok: true,
    value: result.value,
  } satisfies RequirementActionOutcome<RequirementSubmitResult>;
};

export const runRequirementFolderAction = async (actor: Actor) => {
  const result = await runServerEffect(submitRequirementFolder({ actor }));

  if (!result.ok) {
    return failureOutcome(result.error, "folder");
  }

  return {
    ok: true,
    value: result.value,
  } satisfies RequirementActionOutcome<RequirementFolderSubmitResult>;
};

export const runRequirementRemoveAction = async (
  actor: Actor,
  request: Request
) => {
  const formData = await request.formData();

  const decoded = await runServerEffect(
    Schema.decodeEffect(requirementSlugFormSchema, {
      errors: "all",
    })({ requirementSlug: textOf(formData, "requirementSlug") })
  );

  if (!decoded.ok) {
    return failureOutcome(decoded.error, "remove");
  }

  const result = await runServerEffect(
    removeRequirementDraft({
      actor,
      requirementSlug: decoded.value.requirementSlug,
    })
  );

  if (!result.ok) {
    return failureOutcome(result.error, "remove");
  }

  return {
    ok: true,
    value: result.value,
  } satisfies RequirementActionOutcome<RequirementRemoveResult>;
};
