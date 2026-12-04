export {
  authorizePrivateUpload,
  openPrivateFile,
  recordCheckedUpload,
  recordUpload,
} from "./application/files";

export type { PrivateFileGrant, RecordUploadInput } from "./application/files";

export { DocumentsRepository } from "./application/ports/documents-repository";

export type {
  DocumentOwnerQuery,
  DocumentUploadInput,
  DocumentsRepositoryContract,
  FileAccess,
  PrivateFile,
} from "./application/ports/documents-repository";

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
