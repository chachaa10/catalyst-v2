import { createHash, randomUUID } from "node:crypto";

import {
  authorizePrivateUpload,
  checkUpload,
  detectFileType,
  recordCheckedUpload,
  uploadStoredFile,
} from "@catalyst-v2/core/documents";
import type { DocumentOwnerQuery } from "@catalyst-v2/core/documents";
import { validationError } from "@catalyst-v2/core/shared/errors";
import type { AppError } from "@catalyst-v2/core/shared/errors";
import { Effect } from "effect";

import { removeStoredFileOnFailure } from "#lib/server/storage-cleanup.server.ts";
import { uploadProblemMessageOf } from "#lib/server/upload-copy.server.ts";

import type { UploadedFile } from "./result.server";

const newFileKey = () => {
  const prefix = new Date().toISOString().slice(0, 7).replace("-", "/");

  return `files/${prefix}/${randomUUID()}`;
};

export const storePrivateUpload = Effect.fn("web.storePrivateUpload")(
  function* storePrivateUpload(
    input: DocumentOwnerQuery & {
      file: UploadedFile;
      scanStatus?: "clean" | "pending";
    }
  ) {
    const { actor, file, ownerType, type } = input;
    const declaredType = file.contentType.toLowerCase();

    const [problem] = checkUpload({
      declaredType,
      sizeBytes: file.sizeBytes,
      type,
    }).codes;

    if (problem !== undefined) {
      return yield* validationError(
        uploadProblemMessageOf(problem)
      ) satisfies AppError;
    }

    if (
      detectFileType(file.bytes) !== declaredType ||
      file.bytes.byteLength !== file.sizeBytes
    ) {
      return yield* validationError(
        "The file bytes do not match the declared type or size."
      ) satisfies AppError;
    }

    const ownerId = yield* authorizePrivateUpload(input);
    const storageKey = newFileKey();

    yield* uploadStoredFile({
      bytes: file.bytes,
      contentType: declaredType,
      key: storageKey,
    });

    const stored = yield* removeStoredFileOnFailure(
      storageKey,
      recordCheckedUpload({
        actor,
        bytes: file.bytes,
        declaredType,
        fileName: file.fileName,
        ownerId,
        ownerType,
        ...(input.scanStatus === undefined
          ? undefined
          : { scanStatus: input.scanStatus }),
        sizeBytes: file.sizeBytes,
        storageKey,
        type,
      })
    );

    return {
      documentId: stored.id,
      sha256: createHash("sha256").update(file.bytes).digest("hex"),
    };
  }
);
