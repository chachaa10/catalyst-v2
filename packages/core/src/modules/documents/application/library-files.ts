import { authorize } from "@core/modules/identity/identity.public";
import type { Actor } from "@core/shared/actor";
import { validationError } from "@core/shared/errors";
import { Effect } from "effect";

import {
  checkUpload,
  detectFileType,
  maxFileBytes,
} from "../domain/file-policy";
import {
  libraryAcceptedResumeTypes,
  libraryAcceptedSupportingTypes,
} from "../domain/library-policy";
import type {
  LibraryKind,
  LibraryWorkspaceView,
} from "../domain/library-policy";
import { DocumentsRepository } from "./ports/documents-repository";

const pathSeparator = /[/\\]/u;
const unsafeName = /[\p{Cc}\p{Cf}]/gu;
const storedFileKey = /^files\/\d{4}\/\d{2}\/[0-9a-f-]{36}$/u;

const libraryFileName = (value: string) =>
  (value.split(pathSeparator).at(-1) ?? "")
    .replaceAll(unsafeName, "")
    .trim()
    .slice(0, 200);

const documentTypeFor = (kind: LibraryKind) =>
  kind === "resume" ? "resume" : "other";

export const validateLibraryUpload = Effect.fn(
  "documents.validateLibraryUpload"
)(function* validateLibraryUpload(input: {
  actor: Actor;
  bytes: Uint8Array;
  declaredType: string;
  fileName: string;
  kind: LibraryKind;
  sizeBytes: number;
}) {
  yield* authorize({
    action: "upload",
    actor: input.actor,
    resource: "document",
    targetType: "document",
  });
  const declaredType = input.declaredType.trim().toLowerCase();
  const type = documentTypeFor(input.kind);

  const check = checkUpload({
    declaredType,
    sizeBytes: input.sizeBytes,
    type,
  });

  const [problem] = check.problems;

  if (problem !== undefined && problem.length > 0) {
    return yield* validationError(problem);
  }

  const detected = detectFileType(input.bytes);

  if (
    detected === null ||
    detected !== declaredType ||
    input.bytes.byteLength !== input.sizeBytes
  ) {
    return yield* validationError(
      "The file bytes do not match the declared type or size."
    );
  }

  const fileName = libraryFileName(input.fileName);

  if (fileName.length === 0) {
    return yield* validationError("The upload does not hold a file name.");
  }

  return {
    declaredType: detected,
    fileName,
    sizeBytes: input.sizeBytes,
  };
});

export const recordLibraryUpload = Effect.fn("documents.recordLibraryUpload")(
  function* recordLibraryUpload(input: {
    actor: Actor;
    bytes: Uint8Array;
    declaredType: string;
    fileName: string;
    kind: LibraryKind;
    sizeBytes: number;
    storageKey: string;
  }) {
    const checked = yield* validateLibraryUpload(input);

    if (!storedFileKey.test(input.storageKey)) {
      return yield* validationError(
        "The upload does not hold a valid file key."
      );
    }

    const repository = yield* DocumentsRepository;

    return yield* repository.createLibraryFile({
      actorId: input.actor.userId,
      actorRole: input.actor.role,
      fileName: checked.fileName,
      kind: input.kind,
      mimeType: checked.declaredType,
      sizeBytes: checked.sizeBytes,
      storageKey: input.storageKey,
    });
  }
);

export const readDocumentLibrary = Effect.fn("documents.readDocumentLibrary")(
  function* readDocumentLibrary(input: { actor: Actor }) {
    yield* authorize({
      action: "read",
      actor: input.actor,
      resource: "document",
      targetType: "document",
    });
    const repository = yield* DocumentsRepository;
    const workspace = yield* repository.listLibrary(input.actor.userId);

    return {
      acceptedResumeTypes: libraryAcceptedResumeTypes,
      acceptedSupportingTypes: libraryAcceptedSupportingTypes,
      ...workspace,
      maxResumeBytes: maxFileBytes,
      maxSupportingBytes: maxFileBytes,
    } satisfies LibraryWorkspaceView;
  }
);
