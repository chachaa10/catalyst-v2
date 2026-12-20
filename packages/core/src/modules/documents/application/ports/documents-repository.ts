import type { DocumentError } from "@core/modules/documents/application/document-errors";
import type {
  DocumentType,
  ScanStatus,
} from "@core/modules/documents/domain/file-policy";
import type {
  LibraryFileRow,
  LibraryKind,
  LibraryWorkspaceData,
} from "@core/modules/documents/domain/library-policy";
import type { Actor } from "@core/shared/actor";
import type { TransactionService } from "@core/shared/transaction";
import { Context } from "effect";
import type { Effect } from "effect";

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

export interface FileAccess {
  allowed: boolean;
  file: PrivateFile | null;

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

export interface CreateLibraryFileInput {
  actorId: string;
  actorRole: string;
  fileName: string;
  kind: LibraryKind;
  mimeType: string;
  sizeBytes: number;
  storageKey: string;
}

export interface CreateLibraryFileResult {
  file: LibraryFileRow;
  replacedResume: LibraryFileRow | null;
}

export interface DocumentsRepositoryContract {
  readonly createDocument: (
    input: DocumentUploadInput
  ) => Effect.Effect<
    { id: string; scanStatus: ScanStatus },
    DocumentError,
    TransactionService
  >;
  readonly findFile: (
    id: string
  ) => Effect.Effect<PrivateFile | null, DocumentError, TransactionService>;
  readonly resolveUploadOwner: (
    input: DocumentOwnerQuery
  ) => Effect.Effect<string | null, DocumentError, TransactionService>;

  readonly resolveAccess: (input: {
    actor: Actor;
    documentId: string;
  }) => Effect.Effect<FileAccess, DocumentError, TransactionService>;
  readonly listLibrary: (
    actorId: string
  ) => Effect.Effect<LibraryWorkspaceData, DocumentError, TransactionService>;
  readonly createLibraryFile: (
    input: CreateLibraryFileInput
  ) => Effect.Effect<
    CreateLibraryFileResult,
    DocumentError,
    TransactionService
  >;
}

export class DocumentsRepository extends Context.Service<
  DocumentsRepository,
  DocumentsRepositoryContract
>()("catalyst-v2/documents/DocumentsRepository") {}
