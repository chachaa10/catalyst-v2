import { createHash, randomUUID } from "node:crypto";

import {
  FileStorage,
  authorizePrivateUpload,
  checkUpload,
  detectFileType,
} from "@catalyst-v2/core/documents";
import type { Actor } from "@catalyst-v2/core/identity";
import {
  databaseError,
  validationError,
} from "@catalyst-v2/core/shared/errors";
import { Effect } from "effect";

import type { UploadedFormFile } from "#lib/server/student/recruitment/shared/upload.server.ts";
import { uploadProblemMessageOf } from "#lib/server/upload-copy.server.ts";

import { externalRegistrationService } from "./service.server.ts";

const pathSeparator = /[/\\]/u;
const unsafeName = /[\p{Cc}\p{Cf}]/gu;

const newFileKey = () => {
  const prefix = new Date().toISOString().slice(0, 7).replace("-", "/");

  return `files/${prefix}/${randomUUID()}`;
};

const safeFileName = (value: string) => {
  const name = value
    .split(pathSeparator)
    .at(-1)
    ?.replaceAll(unsafeName, "")
    .trim()
    .slice(0, 200);

  return name === undefined || name.length === 0 ? null : name;
};

export const uploadExternalProof = (input: {
  actor: Actor;
  file: UploadedFormFile;
}) =>
  Effect.gen(function* storeExternalProof() {
    const declaredType = input.file.contentType.toLowerCase();
    const fileName = safeFileName(input.file.fileName);

    if (fileName === null) {
      return yield* validationError("The uploaded file has no name.");
    }

    const [problem] = checkUpload({
      declaredType,
      sizeBytes: input.file.sizeBytes,
      type: "company_acceptance",
    }).codes;

    if (problem !== undefined) {
      return yield* validationError(uploadProblemMessageOf(problem));
    }

    if (
      detectFileType(input.file.bytes) !== declaredType ||
      input.file.bytes.byteLength !== input.file.sizeBytes
    ) {
      return yield* validationError(
        "The file bytes do not match the declared type or size."
      );
    }

    const ownerId = yield* authorizePrivateUpload({
      actor: input.actor,
      ownerType: "student_profile",
      type: "company_acceptance",
    });

    const storageKey = newFileKey();

    const storage = yield* FileStorage;

    yield* storage
      .upload({
        bytes: input.file.bytes,
        contentType: declaredType,
        key: storageKey,
      })
      .pipe(
        Effect.mapError(() =>
          databaseError("Could not store the uploaded file.")
        )
      );

    const recorded = yield* externalRegistrationService.recordProofUpload({
      actor: input.actor,
      checksumSha256: createHash("sha256")
        .update(input.file.bytes)
        .digest("hex"),
      fileName,
      mimeType: declaredType,
      sizeBytes: input.file.sizeBytes,
      storageKey,
    });

    return {
      documentId: recorded.documentId,
      ownerId,
      scanStatus: recorded.scanStatus,
    };
  });
