import { randomUUID } from "node:crypto";

import {
  FileStorage,
  authorizePrivateUpload,
  checkUpload,
  detectFileType,
  recordCheckedUpload,
} from "@catalyst-v2/core/documents";
import type { Actor } from "@catalyst-v2/core/identity";
import type { AppError } from "@catalyst-v2/core/shared/errors";
import {
  databaseError,
  validationError,
} from "@catalyst-v2/core/shared/errors";
import { Effect, Result } from "effect";

import { uploadProblemMessageOf } from "#lib/server/upload-copy.server.ts";

export interface RequirementUploadInput {
  actor: Actor;
  allowedMimeTypes: readonly string[];
  bytes: Uint8Array;
  fileName: string;
  mimeType: string;
  placementSlug: string;
  sizeBytes: number;
  uploadError: string;
}

const newFileKey = () => {
  const prefix = new Date().toISOString().slice(0, 7).replace("-", "/");

  return `files/${prefix}/${randomUUID()}`;
};

const deleteStoredObject = (storageKey: string) =>
  Effect.gen(function* deleteRequirementObject() {
    const storage = yield* FileStorage;

    return yield* storage.delete(storageKey);
  }).pipe(
    Effect.mapError(() => databaseError("Could not remove the uploaded file.")),
    Effect.ignore
  );

export const removeRequirementStoredObject = (storageKey: string) =>
  deleteStoredObject(storageKey);

export const storeRequirementUpload = Effect.fn("web.storeRequirementUpload")(
  function* storeRequirementUpload(input: RequirementUploadInput) {
    const declaredType = input.mimeType.toLowerCase();
    const allowed = input.allowedMimeTypes.map((mime) => mime.toLowerCase());

    if (!allowed.includes(declaredType)) {
      return yield* validationError(input.uploadError) satisfies AppError;
    }

    const [problem] = checkUpload({
      declaredType,
      sizeBytes: input.sizeBytes,
      type: "other",
    }).codes;

    if (problem !== undefined) {
      return yield* validationError(
        uploadProblemMessageOf(problem)
      ) satisfies AppError;
    }

    if (
      detectFileType(input.bytes) !== declaredType ||
      input.bytes.byteLength !== input.sizeBytes
    ) {
      return yield* validationError(
        "The file bytes do not match the declared type or size."
      ) satisfies AppError;
    }

    const owner = {
      actor: input.actor,
      ownerId: input.placementSlug,
      ownerType: "placement",
      type: "other" as const,
    };

    const ownerId = yield* authorizePrivateUpload(owner);
    const storageKey = newFileKey();
    const storage = yield* FileStorage;

    yield* storage
      .upload({
        bytes: input.bytes,
        contentType: declaredType,
        key: storageKey,
      })
      .pipe(
        Effect.mapError(() =>
          databaseError("Could not store the uploaded file.")
        )
      );

    const recordResult = yield* recordCheckedUpload({
      actor: input.actor,
      bytes: input.bytes,
      declaredType,
      fileName: input.fileName,
      ownerId,
      ownerType: "placement",
      sizeBytes: input.sizeBytes,
      storageKey,
      type: "other",
    }).pipe(Effect.result);

    if (Result.isFailure(recordResult)) {
      yield* deleteStoredObject(storageKey);

      return yield* recordResult.failure;
    }

    return { documentId: recordResult.success.id, storageKey };
  }
);
