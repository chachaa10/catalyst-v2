export type { Actor } from "@core/shared/actor";

export {
  authorizePrivateUpload,
  openPrivateFile,
  recordCheckedUpload,
  recordUpload,
} from "./application/files";

export type { PrivateFileGrant, RecordUploadInput } from "./application/files";

export {
  readDocumentLibrary,
  recordLibraryUpload,
  validateLibraryUpload,
} from "./application/library-files";

export type {
  LibraryFileKind,
  LibraryFileRow,
  LibraryKind,
  LibraryWorkspaceData,
  LibraryWorkspaceView,
} from "./domain/library-policy";

export {
  libraryAcceptedResumeTypes,
  libraryAcceptedSupportingTypes,
  libraryFileKinds,
  libraryKinds,
} from "./domain/library-policy";

export { DocumentsRepository } from "./application/ports/documents-repository";

export type {
  CreateLibraryFileInput,
  CreateLibraryFileResult,
  DocumentOwnerQuery,
  DocumentUploadInput,
  DocumentsRepositoryContract,
  FileAccess,
  PrivateFile,
} from "./application/ports/documents-repository";

export {
  FileStorageError,
  fileStorageError,
} from "./application/errors/file-storage";

export type { FileStorageFailureReason } from "./application/errors/file-storage";

export { FileStorage } from "./application/ports/file-storage";

export type {
  FileDownloadLinkInput,
  FileStorageContract,
  FileUploadInput,
} from "./application/ports/file-storage";

export type {
  DocumentType,
  ScanStatus,
  UploadCheck,
} from "./domain/file-policy";

export {
  canDownloadFile,
  checkUpload,
  detectFileType,
  documentTypes,
  fileTypesFor,
  isFileBlocked,
  maxFileBytes,
  scanStatuses,
  signedLinkSeconds,
} from "./domain/file-policy";

export {
  documentTypeSchema,
  privateFileSchema,
  scanStatusSchema,
  signedLinkSecondsSchema,
  uploadRecordSchema,
} from "./documents.contract";

export type {
  PrivateFilePayload,
  UploadRecordPayload,
} from "./documents.contract";
