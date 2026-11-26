import { createHash, randomUUID } from "node:crypto";

import {
  authorizePrivateUpload,
  checkUpload,
  detectFileType,
  recordCheckedUpload,
} from "@catalyst-v2/core/documents";
import type { DocumentOwnerQuery } from "@catalyst-v2/core/documents";
import {
  databaseError,
  validationError,
} from "@catalyst-v2/core/shared/errors";
import { Effect } from "effect";

import { getStorage } from "../../neon.server";
import type { UploadedFile } from "./result.server";

const newFileKey = (): string => {
  const prefix = new Date().toISOString().slice(0, 7).replace("-", "/");
  return `files/${prefix}/${randomUUID()}`;
};

/** Store the verified bytes. A role action supplies the owner and type. */
export const storePrivateUpload = Effect.fn("web.storePrivateUpload")(
  function* storePrivateUpload(
    input: DocumentOwnerQuery & { file: UploadedFile }
  ) {
    const { actor, file, ownerType, type } = input;
    const declaredType = file.contentType.toLowerCase();
    const [problem] = checkUpload({
      declaredType,
      sizeBytes: file.sizeBytes,
      type,
    }).problems;
    if (problem) {
      return yield* validationError(problem);
    }
    if (
      detectFileType(file.bytes) !== declaredType ||
      file.bytes.byteLength !== file.sizeBytes
    ) {
      return yield* validationError(
        "The file bytes do not match the declared type or size."
      );
    }

    const ownerId = yield* authorizePrivateUpload(input);
    const storageKey = newFileKey();
    yield* Effect.tryPromise({
      catch: () => databaseError("Could not store the uploaded file."),
      try: () =>
        getStorage().upload(storageKey, file.bytes, {
          contentType: declaredType,
        }),
    });

    const stored = yield* recordCheckedUpload({
      actor,
      bytes: file.bytes,
      declaredType,
      fileName: file.fileName,
      ownerId,
      ownerType,
      sizeBytes: file.sizeBytes,
      storageKey,
      type,
    });
    return {
      documentId: stored.id,
      sha256: createHash("sha256").update(file.bytes).digest("hex"),
    };
  }
);
