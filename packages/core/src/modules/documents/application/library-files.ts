import type { AuditInput } from "@core/modules/audit/audit.public";
import { recordAuditEvent } from "@core/modules/audit/audit.public";
import {
  checkUpload,
  detectFileType,
  maxFileBytes,
} from "@core/modules/documents/domain/file-policy";
import {
  libraryAcceptedResumeTypes,
  libraryAcceptedSupportingTypes,
} from "@core/modules/documents/domain/library-policy";
import type {
  LibraryKind,
  LibraryWorkspaceView,
} from "@core/modules/documents/domain/library-policy";
import { authorize } from "@core/modules/identity/identity.public";
import type { Actor } from "@core/shared/actor";
import { mapTransactionFailure } from "@core/shared/transaction";
import { Effect } from "effect";

import {
  documentDatabaseError,
  documentErrorFromIdentity,
  documentValidationError,
} from "./document-errors";
import type { DocumentDatabaseReason, DocumentError } from "./document-errors";
import { DocumentsRepository } from "./ports/documents-repository";

const authorizeDocument = (input: Parameters<typeof authorize>[0]) =>
  authorize(input).pipe(Effect.mapError(documentErrorFromIdentity));

const inDocumentTransaction = <A, R>(
  reason: DocumentDatabaseReason,
  effect: Effect.Effect<A, DocumentError, R>
) =>
  mapTransactionFailure(effect, (cause) =>
    documentDatabaseError(reason, cause)
  );

const recordDocumentAudits = (
  events: readonly AuditInput[],
  reason: DocumentDatabaseReason
) =>
  Effect.forEach(
    events,
    (event) =>
      recordAuditEvent(event).pipe(
        Effect.mapError((cause) => documentDatabaseError(reason, cause))
      ),
    { discard: true }
  );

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
  yield* authorizeDocument({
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

  const [problem] = check.codes;

  if (problem !== undefined) {
    return yield* documentValidationError(problem);
  }

  const detected = detectFileType(input.bytes);

  if (
    detected === null ||
    detected !== declaredType ||
    input.bytes.byteLength !== input.sizeBytes
  ) {
    return yield* documentValidationError("bytes_mismatch");
  }

  const fileName = libraryFileName(input.fileName);

  if (fileName.length === 0) {
    return yield* documentValidationError("upload_name_missing");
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
      return yield* documentValidationError("upload_key_invalid");
    }

    const repository = yield* DocumentsRepository;

    return yield* inDocumentTransaction(
      "save_library_file",
      Effect.gen(function* recordLibraryUploadEffect() {
        const outcome = yield* repository.createLibraryFile({
          actorId: input.actor.userId,
          actorRole: input.actor.role,
          fileName: checked.fileName,
          kind: input.kind,
          mimeType: checked.declaredType,
          sizeBytes: checked.sizeBytes,
          storageKey: input.storageKey,
        });

        yield* recordDocumentAudits(outcome.auditEvents, "save_library_file");

        return {
          file: outcome.file,
          replacedResume: outcome.replacedResume,
        };
      })
    );
  }
);

export const readDocumentLibrary = Effect.fn("documents.readDocumentLibrary")(
  function* readDocumentLibrary(input: { actor: Actor }) {
    yield* authorizeDocument({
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
