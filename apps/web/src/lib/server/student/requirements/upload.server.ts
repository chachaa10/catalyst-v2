import { randomUUID } from "node:crypto";

import {
  authorizePrivateUpload,
  checkUpload,
  detectFileType,
  recordCheckedUpload,
  uploadStoredFile,
} from "@catalyst-v2/core/documents";
import type { Actor } from "@catalyst-v2/core/identity";
import type { AppError } from "@catalyst-v2/core/shared/errors";
import { validationError } from "@catalyst-v2/core/shared/errors";
import { Effect } from "effect";

import {
  deleteStoredFile,
  removeStoredFileOnFailure,
} from "#lib/server/storage-cleanup.server.ts";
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

export const removeRequirementStoredObject = (storageKey: string) =>
  deleteStoredFile(storageKey);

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

    yield* uploadStoredFile({
      bytes: input.bytes,
      contentType: declaredType,
      key: storageKey,
    });

    return yield* removeStoredFileOnFailure(
      storageKey,
      recordCheckedUpload({
        actor: input.actor,
        bytes: input.bytes,
        declaredType,
        fileName: input.fileName,
        ownerId,
        ownerType: "placement",
        sizeBytes: input.sizeBytes,
        storageKey,
        type: "other",
      }).pipe(
        Effect.map((recorded) => ({ documentId: recorded.id, storageKey }))
      )
    );
  }
);
