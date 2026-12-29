export type { Actor } from "@core/shared/actor";

export {
  DocumentConflictError,
  DocumentDatabaseError,
  DocumentForbiddenError,
  DocumentNotFoundError,
  DocumentValidationError,
  documentConflictError,
  documentDatabaseError,
  documentErrorFromIdentity,
  documentForbiddenError,
  documentNotFoundError,
  documentValidationError,
  isDocumentError,
} from "./application/document-errors";

export type {
  DocumentConflictReason,
  DocumentDatabaseReason,
  DocumentError,
  DocumentForbiddenReason,
  DocumentNotFoundReason,
  DocumentValidationReason,
} from "./application/document-errors";

export {
  authorizePrivateUpload,
  authorizeStoredFileDownload,
  checkStoredFileAccess,
  openPrivateFile,
  checkEvidence,
  evidenceLimit,
  registerEvidence,
  recordCheckedUpload,
  recordUpload,
  storeCompanyLogo,
} from "./application/files";

export type {
  PrivateFileGrant,
  RecordUploadInput,
  StoredFileDownloadAccess,
} from "./application/files";

export {
  purgeExpiredFiles,
  uploadStoredFile,
} from "./application/stored-files";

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
  ExpiredFileCandidate,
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
  UploadProblemCode,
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
  uploadProblemCodes,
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
