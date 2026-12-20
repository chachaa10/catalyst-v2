import { Data } from "effect";

export type DocumentConflictReason = "file_not_ready";

export class DocumentConflictError extends Data.TaggedError(
  "DocumentConflictError"
)<{
  readonly reason: DocumentConflictReason;
  readonly transient: false;
}> {}

export const documentConflictError = (reason: DocumentConflictReason) =>
  new DocumentConflictError({ reason, transient: false });
