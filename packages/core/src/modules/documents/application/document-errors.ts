import { isDatabaseIdentityFailure } from "@core/shared/errors";

import { DocumentConflictError } from "./errors/conflict";
import {
  DocumentDatabaseError,
  documentDatabaseError,
} from "./errors/database";
import { FileStorageError } from "./errors/file-storage";
import {
  DocumentForbiddenError,
  documentForbiddenError,
} from "./errors/forbidden";
import { DocumentNotFoundError } from "./errors/not-found";
import { DocumentValidationError } from "./errors/validation";

export {
  DocumentConflictError,
  documentConflictError,
} from "./errors/conflict";

export type { DocumentConflictReason } from "./errors/conflict";

export {
  DocumentDatabaseError,
  documentDatabaseError,
} from "./errors/database";

export type { DocumentDatabaseReason } from "./errors/database";

export {
  DocumentForbiddenError,
  documentForbiddenError,
} from "./errors/forbidden";

export type { DocumentForbiddenReason } from "./errors/forbidden";

export {
  DocumentNotFoundError,
  documentNotFoundError,
} from "./errors/not-found";

export type { DocumentNotFoundReason } from "./errors/not-found";

export {
  DocumentValidationError,
  documentValidationError,
} from "./errors/validation";

export type { DocumentValidationReason } from "./errors/validation";

export type DocumentError =
  | DocumentValidationError
  | DocumentNotFoundError
  | DocumentForbiddenError
  | DocumentConflictError
  | DocumentDatabaseError
  | FileStorageError;

export const isDocumentError = (value: unknown): value is DocumentError =>
  value instanceof DocumentValidationError ||
  value instanceof DocumentNotFoundError ||
  value instanceof DocumentForbiddenError ||
  value instanceof DocumentConflictError ||
  value instanceof DocumentDatabaseError ||
  value instanceof FileStorageError;

export const documentErrorFromIdentity = (cause: unknown) =>
  isDatabaseIdentityFailure(cause)
    ? documentDatabaseError("authorize", cause)
    : documentForbiddenError("action_not_allowed");
