import { Context } from "effect";
import type { Effect } from "effect";

import type { Actor } from "../../../../shared/actor";
import type { AppError } from "../../../../shared/errors";
import type { DocumentType, ScanStatus } from "../../domain/file-policy";

/** The file metadata that a private download reads. No file body passes here. */
export interface PrivateFile {
  declaredType: string;
  fileName: string;
  id: string;
  ownerId: string;
  ownerType: string;
  scanStatus: ScanStatus;
  sizeBytes: number;
  storageKey: string;
  type: DocumentType;
}

/**
 * The record scope of one file.
 * `allowed` says the actor reaches the record. The scan state decides whether
 * the file may leave the store.
 */
export interface FileAccess {
  allowed: boolean;
  file: PrivateFile | null;
  /** The scope name that the audit row records. It holds no personal data. */
  scope: string;
}

export interface DocumentOwnerQuery {
  actor: Actor;
  ownerId?: string | null;
  ownerType: string;
  type: DocumentType;
}

export interface DocumentUploadInput extends DocumentOwnerQuery {
  declaredType: string;
  detectedType: string | null;
  fileName: string;
  ownerId: string;
  ownerType: string;
  sizeBytes: number;
  storageKey: string;
  type: DocumentType;
}

export interface DocumentsRepositoryShape {
  readonly createDocument: (
    input: DocumentUploadInput
  ) => Effect.Effect<{ id: string; scanStatus: ScanStatus }, AppError>;
  readonly findFile: (
    id: string
  ) => Effect.Effect<PrivateFile | null, AppError>;
  readonly resolveUploadOwner: (
    input: DocumentOwnerQuery
  ) => Effect.Effect<string | null, AppError>;
  /** The record scope for the actor. It joins the record that owns the file. */
  readonly resolveAccess: (input: {
    actor: Actor;
    documentId: string;
  }) => Effect.Effect<FileAccess, AppError>;
}

export class DocumentsRepository extends Context.Service<
  DocumentsRepository,
  DocumentsRepositoryShape
>()("catalyst-v2/documents/DocumentsRepository") {}
