import { Effect } from "effect";

import type { Actor } from "../../../shared/actor";
import {
  conflictError,
  forbiddenError,
  notFoundError,
  validationError,
} from "../../../shared/errors";
import type { AuditSensitiveRead } from "../../audit/audit.public";
import {
  recordAuditEvent,
  recordSensitiveRead,
} from "../../audit/audit.public";
import { authorize } from "../../identity/identity.public";
import type { DocumentType } from "../domain/file-policy";
import {
  canDownloadFile,
  checkUpload,
  detectFileType,
  signedLinkSeconds,
} from "../domain/file-policy";
import { DocumentsRepository } from "./ports/documents-repository";
import type { DocumentOwnerQuery } from "./ports/documents-repository";

export interface RecordUploadInput {
  actor: Actor;
  declaredType: string;
  fileName: string;
  ownerId: string;
  ownerType: string;
  sizeBytes: number;
  storageKey: string;
  type: DocumentType;
}

export const authorizePrivateUpload = Effect.fn(
  "documents.authorizePrivateUpload"
)(function* authorizePrivateUpload(input: DocumentOwnerQuery) {
  yield* authorize({
    action: "upload",
    actor: input.actor,
    resource: "document",
    targetId: input.ownerId,
    targetType: "document",
  });
  const repository = yield* DocumentsRepository;
  const ownerId = yield* repository.resolveUploadOwner(input);
  if (!ownerId) {
    return yield* forbiddenError("You cannot upload files for this record.");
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
  const [firstProblem] = checkUpload(input).problems;
  if (firstProblem) {
    return yield* validationError(firstProblem);
  }
  if (!storedFileKey.test(input.storageKey)) {
    return yield* validationError("The upload does not hold a valid file key.");
  }
  const fileName = input.fileName
    .split(pathSeparator)
    .at(-1)
    ?.replaceAll(unsafeName, "")
    .trim()
    .slice(0, 200);
  if (!fileName) {
    return yield* validationError("The upload does not hold a file name.");
  }
  const repository = yield* DocumentsRepository;
  return yield* repository.createDocument({
    ...input,
    declaredType: input.declaredType.toLowerCase(),
    detectedType,
    fileName,
  });
});

/** Record a file that still needs a type check. */
export const recordUpload = (input: RecordUploadInput) =>
  saveUpload(input, null);

/** Record a stored file after the server checks its bytes. */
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
      return yield* validationError(
        "The file bytes do not match the declared type or size."
      );
    }
    return yield* saveUpload(input, type);
  }
);

/** The audit row names the kind of read. It holds no file data. */
const sensitiveReadFor = (type: DocumentType): AuditSensitiveRead => {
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
  if (type === "moa") {
    return "moa";
  }
  if (type === "narrative_report") {
    return "narrative_report";
  }
  if (type === "weekly_report") {
    return "war_submission";
  }
  return "clearance_folder";
};

export interface PrivateFileGrant {
  declaredType: string;
  documentId: string;
  fileName: string;
  /** The store key. The web layer signs a short link for it. */
  storageKey: string;
  /** The link lifetime in seconds. */
  expiresIn: number;
}

/**
 * Check the record scope, then hand out a short-lived grant.
 * The file never shows inline. A failed scope check writes a denial row.
 */
export const openPrivateFile = Effect.fn("documents.openPrivateFile")(
  function* openPrivateFile(input: { actor: Actor; documentId: string }) {
    yield* authorize({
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
      return yield* notFoundError("File not found.");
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
      });
      return yield* forbiddenError("The file belongs to another record.");
    }
    if (!canDownloadFile(access.file.scanStatus)) {
      return yield* conflictError("The file is not ready for a download.");
    }
    yield* recordSensitiveRead({
      actor: input.actor,
      read: sensitiveReadFor(access.file.type),
      targetId: input.documentId,
      targetType: "document",
    });
    return {
      declaredType: access.file.declaredType,
      documentId: access.file.id,
      expiresIn: signedLinkSeconds,
      fileName: access.file.fileName,
      storageKey: access.file.storageKey,
    } satisfies PrivateFileGrant;
  }
);
