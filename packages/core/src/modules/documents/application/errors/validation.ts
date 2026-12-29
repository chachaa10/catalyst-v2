import { Data } from "effect";

export type DocumentValidationReason =
  | "file_type_pdf"
  | "file_type_scan"
  | "upload_quota"
  | "file_empty"
  | "file_too_large"
  | "upload_key_invalid"
  | "upload_name_missing"
  | "bytes_mismatch";

export class DocumentValidationError extends Data.TaggedError(
  "DocumentValidationError"
)<{
  readonly reason: DocumentValidationReason;
  readonly transient: false;
}> {}

export const documentValidationError = (reason: DocumentValidationReason) =>
  new DocumentValidationError({ reason, transient: false });
