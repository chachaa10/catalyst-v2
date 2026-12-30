import type { AuditInput } from "@core/modules/audit/audit.public";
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
  scanStatus?: ScanStatus;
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
  auditEvents: readonly AuditInput[];
  file: LibraryFileRow;
  replacedResume: LibraryFileRow | null;
}

export interface ExpiredFileCandidate {
  readonly id: string;
  readonly storageKey: string;
}

export interface DocumentsRepositoryContract {
  readonly canUploadCompanyLogo: (input: {
    actor: Actor;
    companyId: string;
  }) => Effect.Effect<boolean, DocumentError>;
  readonly createCompanyLogoFile: (input: {
    actorId: string;
    companyId: string;
    fileName: string;
    mimeType: string;
    sizeBytes: number;
    storageKey: string;
  }) => Effect.Effect<{ id: string; slug: string }, DocumentError>;
  readonly createDocument: (input: DocumentUploadInput) => Effect.Effect<
    {
      auditEvents: readonly AuditInput[];
      id: string;
      scanStatus: ScanStatus;
    },
    DocumentError
  >;
  readonly findFile: (
    id: string
  ) => Effect.Effect<PrivateFile | null, DocumentError>;
  readonly resolveUploadOwner: (
    input: DocumentOwnerQuery
  ) => Effect.Effect<string | null, DocumentError>;

  readonly resolveAccess: (input: {
    actor: Actor;
    documentId: string;
  }) => Effect.Effect<FileAccess, DocumentError>;
  readonly resolveAccessByStorageKey: (input: {
    actor: Actor;
    storageKey: string;
  }) => Effect.Effect<FileAccess | null, DocumentError>;
  readonly isPublicCompanyLogo: (
    storageKey: string
  ) => Effect.Effect<boolean, DocumentError>;
  readonly isVerificationEvidence: (
    storageKey: string
  ) => Effect.Effect<boolean, DocumentError>;
  readonly listLibrary: (
    actorId: string
  ) => Effect.Effect<LibraryWorkspaceData, DocumentError>;
  readonly createLibraryFile: (
    input: CreateLibraryFileInput
  ) => Effect.Effect<CreateLibraryFileResult, DocumentError>;
  readonly userBytes: (
    userId: string,
    lock: boolean
  ) => Effect.Effect<number, DocumentError>;
  readonly sumStoredBytes: Effect.Effect<number, DocumentError>;
  readonly listExpiredUnreferencedFiles: (input: {
    limit: number;
    now: Date;
  }) => Effect.Effect<readonly ExpiredFileCandidate[], DocumentError>;
  readonly deleteExpiredUnreferencedFile: (input: {
    id: string;
    now: Date;
  }) => Effect.Effect<boolean, DocumentError>;
}

export class DocumentsRepository extends Context.Service<
  DocumentsRepository,
  DocumentsRepositoryContract
>()("catalyst-v2/documents/DocumentsRepository") {}
