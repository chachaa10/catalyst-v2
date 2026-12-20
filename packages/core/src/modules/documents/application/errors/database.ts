import { Data } from "effect";

export type DocumentDatabaseReason =
  | "authorize"
  | "record_file"
  | "read_file"
  | "check_upload_scope"
  | "check_file"
  | "load_documents"
  | "save_library_file";

export class DocumentDatabaseError extends Data.TaggedError(
  "DocumentDatabaseError"
)<{
  readonly cause?: unknown;
  readonly reason: DocumentDatabaseReason;
  readonly transient: true;
}> {}

export const documentDatabaseError = (
  reason: DocumentDatabaseReason,
  cause?: unknown
) => new DocumentDatabaseError({ cause, reason, transient: true });
