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
  signedLinkSeconds,
} from "../domain/file-policy";
import { DocumentsRepository } from "./ports/documents-repository";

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

/**
 * Record one uploaded file.
 * The browser already wrote the body to the store. This command checks the
 * declared type, the size, and the record owner, then writes the metadata.
 */
export const recordUpload = Effect.fn("documents.recordUpload")(
  function* recordUpload(input: RecordUploadInput) {
    yield* authorize({
      action: "upload",
      actor: input.actor,
      resource: "document",
      targetId: input.ownerId,
      targetType: "document",
    });
    const check = checkUpload(input);
    const [firstProblem] = check.problems;
    if (firstProblem) {
      return yield* validationError(firstProblem);
    }
    if (input.storageKey.trim().length === 0) {
      return yield* validationError("The upload holds no stored file.");
    }
    const repository = yield* DocumentsRepository;
    const created = yield* repository.createDocument({
      actorId: input.actor.userId,
      declaredType: input.declaredType.toLowerCase(),
      fileName: input.fileName.trim().slice(0, 200),
      ownerId: input.ownerId,
      ownerType: input.ownerType,
      sizeBytes: input.sizeBytes,
      storageKey: input.storageKey.trim(),
      type: input.type,
    });
    yield* recordAuditEvent({
      action: "document.upload",
      actorId: input.actor.userId,
      actorRole: input.actor.role,
      metadata: { sizeBytes: input.sizeBytes, type: input.type },
      outcome: "done",
      targetId: created.id,
      targetType: "document",
    });
    return created;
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
