import { randomUUID } from "node:crypto";

import type { AuditInput } from "@core/modules/audit/audit.public";
import {
  recordAuditEvent,
  recordSensitiveRead,
} from "@core/modules/audit/audit.public";
import type {
  DocumentType,
  ScanStatus,
} from "@core/modules/documents/domain/file-policy";
import {
  canDownloadFile,
  checkUpload,
  detectFileType,
  signedLinkSeconds,
} from "@core/modules/documents/domain/file-policy";
import { authorize } from "@core/modules/identity/identity.public";
import type { Actor } from "@core/shared/actor";
import { mapTransactionFailure } from "@core/shared/transaction";
import { Config, DateTime, Effect } from "effect";

import {
  documentConflictError,
  documentDatabaseError,
  documentErrorFromIdentity,
  documentForbiddenError,
  documentNotFoundError,
  documentValidationError,
} from "./document-errors";
import type { DocumentDatabaseReason, DocumentError } from "./document-errors";
import { DocumentsRepository } from "./ports/documents-repository";
import type { DocumentOwnerQuery } from "./ports/documents-repository";
import { FileStorage } from "./ports/file-storage";
import { uploadStoredFile } from "./stored-files";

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

export interface RecordUploadInput {
  actor: Actor;
  declaredType: string;
  fileName: string;
  ownerId: string;
  ownerType: string;
  scanStatus?: ScanStatus;
  sizeBytes: number;
  storageKey: string;
  type: DocumentType;
}

export const authorizePrivateUpload = Effect.fn(
  "documents.authorizePrivateUpload"
)(function* authorizePrivateUpload(input: DocumentOwnerQuery) {
  const access: Parameters<typeof authorize>[0] = {
    action: "upload",
    actor: input.actor,
    resource: "document",
    targetType: "document",
  };

  if (input.ownerId !== undefined) {
    access.targetId = input.ownerId;
  }

  yield* authorizeDocument(access);
  const repository = yield* DocumentsRepository;
  const ownerId = yield* repository.resolveUploadOwner(input);

  if (ownerId === null || ownerId === "") {
    return yield* documentForbiddenError("upload_scope");
  }

  return ownerId;
});

const pathSeparator = /[/\\]/u;
const unsafeName = /[\p{Cc}\p{Cf}]/gu;
const storedFileKey = /^files\/\d{4}\/\d{2}\/[0-9a-f-]{36}$/u;

const saveUpload = Effect.fn("documents.saveUpload")(function* saveUpload(
  input: RecordUploadInput,
  detectedType: string | null
) {
  yield* authorizePrivateUpload(input);
  const [firstProblem] = checkUpload(input).codes;

  if (firstProblem !== undefined) {
    return yield* documentValidationError(firstProblem);
  }

  if (!storedFileKey.test(input.storageKey)) {
    return yield* documentValidationError("upload_key_invalid");
  }

  const fileName = input.fileName
    .split(pathSeparator)
    .at(-1)
    ?.replaceAll(unsafeName, "")
    .trim()
    .slice(0, 200);

  if (fileName === undefined || fileName === "") {
    return yield* documentValidationError("upload_name_missing");
  }

  const repository = yield* DocumentsRepository;

  return yield* inDocumentTransaction(
    "record_file",
    Effect.gen(function* saveUploadEffect() {
      const outcome = yield* repository.createDocument({
        ...input,
        declaredType: input.declaredType.toLowerCase(),
        detectedType,
        fileName,
      });

      yield* recordDocumentAudits(outcome.auditEvents, "record_file");

      return { id: outcome.id, scanStatus: outcome.scanStatus };
    })
  );
});

export const recordUpload = (input: RecordUploadInput) =>
  saveUpload(input, null);

export const recordCheckedUpload = Effect.fn("documents.recordCheckedUpload")(
  function* recordCheckedUpload(
    input: RecordUploadInput & { bytes: Uint8Array }
  ) {
    const type = detectFileType(input.bytes);

    if (
      type === null ||
      type !== input.declaredType.toLowerCase() ||
      input.sizeBytes !== input.bytes.byteLength
    ) {
      return yield* documentValidationError("bytes_mismatch");
    }

    return yield* saveUpload(input, type);
  }
);

const sensitiveReadFor = (type: DocumentType) => {
  if (type === "resume" || type === "cover_letter") {
    return type;
  }

  if (
    type === "business_license" ||
    type === "registration" ||
    type === "representative_authority"
  ) {
    return "company_document";
  }

  if (type === "weekly_report") {
    return "weekly_report";
  }

  return "document_submission";
};

export interface PrivateFileGrant {
  declaredType: string;
  documentId: string;
  fileName: string;

  storageKey: string;

  expiresIn: number;
}

export const checkStoredFileAccess = Effect.fn(
  "documents.checkStoredFileAccess"
)(function* checkStoredFileAccess(input: { actor: Actor; storageKey: string }) {
  const repository = yield* DocumentsRepository;
  const access = yield* repository.resolveAccessByStorageKey(input);

  return (
    access !== null &&
    access.allowed &&
    access.file !== null &&
    canDownloadFile(access.file.scanStatus)
  );
});

export type StoredFileDownloadAccess = "allow" | "not_found" | "unavailable";

const verificationEvidenceOf = (storageKey: string) =>
  Effect.gen(function* verificationEvidenceOfEffect() {
    const repository = yield* DocumentsRepository;

    return yield* repository.isVerificationEvidence(storageKey).pipe(
      Effect.match({
        onFailure: () => null,
        onSuccess: (isEvidence) => isEvidence,
      })
    );
  });

const publicLogoOf = (storageKey: string) =>
  Effect.gen(function* publicLogoOfEffect() {
    const repository = yield* DocumentsRepository;

    return yield* repository.isPublicCompanyLogo(storageKey).pipe(
      Effect.match({
        onFailure: () => null,
        onSuccess: (isLogo) => isLogo,
      })
    );
  });

const authorizeUnboundDownload = (storageKey: string) =>
  Effect.gen(function* authorizeUnboundDownloadEffect() {
    const publicLogo = yield* publicLogoOf(storageKey);

    if (publicLogo === null) {
      return "unavailable" satisfies StoredFileDownloadAccess;
    }

    if (!publicLogo) {
      return "not_found" satisfies StoredFileDownloadAccess;
    }

    const evidence = yield* verificationEvidenceOf(storageKey);

    if (evidence === null) {
      return "unavailable" satisfies StoredFileDownloadAccess;
    }

    return evidence
      ? ("not_found" satisfies StoredFileDownloadAccess)
      : ("allow" satisfies StoredFileDownloadAccess);
  });

const authorizeBoundDownload = (input: {
  actor: Actor;
  grantRole: string;
  storageKey: string;
}) =>
  Effect.gen(function* authorizeBoundDownloadEffect() {
    const access = yield* checkStoredFileAccess({
      actor: input.actor,
      storageKey: input.storageKey,
    }).pipe(
      Effect.match({
        onFailure: () => "unavailable" as const,
        onSuccess: (allowed) =>
          allowed ? ("allow" as const) : ("not_found" as const),
      })
    );

    if (access !== "allow") {
      return access;
    }

    if (input.grantRole !== "auditor") {
      return "allow" satisfies StoredFileDownloadAccess;
    }

    const evidence = yield* verificationEvidenceOf(input.storageKey);

    if (evidence === null) {
      return "unavailable" satisfies StoredFileDownloadAccess;
    }

    return evidence
      ? ("not_found" satisfies StoredFileDownloadAccess)
      : ("allow" satisfies StoredFileDownloadAccess);
  });

export const authorizeStoredFileDownload = Effect.fn(
  "documents.authorizeStoredFileDownload"
)(function* authorizeStoredFileDownload(input: {
  actor: Actor | null;
  grantRole: string | undefined;
  grantUserId: string | undefined;
  storageKey: string;
}) {
  if (input.grantUserId === undefined) {
    return yield* authorizeUnboundDownload(input.storageKey);
  }

  if (
    input.actor === null ||
    input.grantRole === undefined ||
    input.grantRole.length === 0 ||
    input.actor.role !== input.grantRole
  ) {
    return "not_found" satisfies StoredFileDownloadAccess;
  }

  return yield* authorizeBoundDownload({
    actor: input.actor,
    grantRole: input.grantRole,
    storageKey: input.storageKey,
  });
});

export const openPrivateFile = Effect.fn("documents.openPrivateFile")(
  function* openPrivateFile(input: { actor: Actor; documentId: string }) {
    yield* authorizeDocument({
      action: "download",
      actor: input.actor,
      resource: "document",
      targetId: input.documentId,
      targetType: "document",
    });
    const repository = yield* DocumentsRepository;

    const access = yield* repository.resolveAccess({
      actor: input.actor,
      documentId: input.documentId,
    });

    if (!access.file) {
      return yield* documentNotFoundError("file");
    }

    if (!access.allowed) {
      yield* recordAuditEvent({
        action: "document.download",
        actorId: input.actor.userId,
        actorRole: input.actor.role,
        metadata: { scope: access.scope },
        outcome: "denied",
        reason: "out of scope",
        targetId: input.documentId,
        targetType: "document",
      }).pipe(
        Effect.mapError((cause) => documentDatabaseError("check_file", cause))
      );

      return yield* documentForbiddenError("file_scope");
    }

    if (!canDownloadFile(access.file.scanStatus)) {
      return yield* documentConflictError("file_not_ready");
    }

    yield* recordSensitiveRead({
      actor: input.actor,
      read: sensitiveReadFor(access.file.type),
      targetId: input.documentId,
      targetType: "document",
    }).pipe(
      Effect.mapError((cause) => documentDatabaseError("read_file", cause))
    );

    return {
      declaredType: access.file.declaredType,
      documentId: access.file.id,
      expiresIn: signedLinkSeconds,
      fileName: access.file.fileName,
      storageKey: access.file.storageKey,
    } satisfies PrivateFileGrant;
  }
);

const logoMimeTypes = new Set(["image/jpeg", "image/png"]);
const logoMaxBytes = 524_288;

export const storeCompanyLogo = Effect.fn("documents.storeCompanyLogo")(
  function* storeCompanyLogo(input: {
    actor: Actor;
    bytes: Uint8Array;
    companyId: string;
    fileName: string;
    mimeType: string;
    sizeBytes: number;
  }) {
    yield* authorizeDocument({
      action: "upload",
      actor: input.actor,
      resource: "document",
      targetType: "document",
    });

    if (input.actor.role !== "company_representative") {
      return yield* documentForbiddenError("upload_scope");
    }

    const repository = yield* DocumentsRepository;

    const allowed = yield* repository.canUploadCompanyLogo({
      actor: input.actor,
      companyId: input.companyId,
    });

    if (!allowed) {
      return yield* documentForbiddenError("upload_scope");
    }

    const detected = detectFileType(input.bytes);

    if (
      !logoMimeTypes.has(input.mimeType) ||
      detected !== input.mimeType ||
      input.sizeBytes <= 0 ||
      input.sizeBytes > logoMaxBytes ||
      input.bytes.byteLength !== input.sizeBytes
    ) {
      return yield* documentValidationError("bytes_mismatch");
    }

    const fileName = input.fileName
      .split(pathSeparator)
      .at(-1)
      ?.replaceAll(unsafeName, "")
      .trim()
      .slice(0, 200);

    if (fileName === undefined || fileName === "") {
      return yield* documentValidationError("upload_name_missing");
    }

    const now = yield* DateTime.nowAsDate;
    const storageKey = `files/${now.toISOString().slice(0, 7).replace("-", "/")}/${randomUUID()}`;
    const storage = yield* FileStorage;

    yield* uploadStoredFile({
      bytes: input.bytes,
      contentType: input.mimeType,
      key: storageKey,
    });

    return yield* repository
      .createCompanyLogoFile({
        actorId: input.actor.userId,
        companyId: input.companyId,
        fileName,
        mimeType: input.mimeType,
        sizeBytes: input.sizeBytes,
        storageKey,
      })
      .pipe(Effect.tapError(() => Effect.ignore(storage.delete(storageKey))));
  }
);

interface Evidence {
  actor: Actor;
  placementId: string;
  type: "other" | "narrative_report";
  sizeBytes: number;
}

export const evidenceLimit = (type: Evidence["type"]) =>
  type === "other"
    ? Config.Int("PEF_MAX_MB").pipe(Config.withDefault(10))
    : Config.Int("NARRATIVE_MAX_MB").pipe(Config.withDefault(25));

export const checkEvidence = Effect.fn("documents.checkEvidence")(
  function* checkEvidence(input: Evidence, lock?: boolean) {
    const ownerId = yield* authorizePrivateUpload({
      ...input,
      ownerType: "placement",
      ownerId: input.placementId,
    });

    const repository = yield* DocumentsRepository;

    const quota = yield* Config.Int("STUDENT_UPLOAD_QUOTA_MB").pipe(
      Config.withDefault(200)
    );

    const synthetic = yield* Config.Boolean("SYNTHETIC_FILE_VALIDATION").pipe(
      Config.withDefault(true)
    );

    if (!synthetic) {
      return yield* documentConflictError("file_not_ready");
    }

    const limit = yield* evidenceLimit(input.type);
    const used = yield* repository.userBytes(input.actor.userId, lock === true);

    if (
      !Number.isSafeInteger(input.sizeBytes) ||
      input.sizeBytes < 5 ||
      input.sizeBytes > limit * 1_048_576 ||
      input.sizeBytes > quota * 1_048_576
    ) {
      return yield* documentValidationError("file_too_large");
    }

    if (used + input.sizeBytes > quota * 1_048_576) {
      return yield* documentValidationError("upload_quota");
    }

    return ownerId;
  }
);

export const registerEvidence = Effect.fn("documents.registerEvidence")(
  function* registerEvidence(
    input: Evidence & { fileName: string; storageKey: string }
  ) {
    const ownerId = yield* checkEvidence(input, true);
    const repository = yield* DocumentsRepository;

    const outcome = yield* repository.createDocument({
      ...input,
      ownerId,
      ownerType: "placement",
      declaredType: "application/pdf",
      detectedType: "application/pdf",
      scanStatus: "clean",
    });

    yield* recordDocumentAudits(outcome.auditEvents, "record_file");

    return outcome.id;
  }
);
