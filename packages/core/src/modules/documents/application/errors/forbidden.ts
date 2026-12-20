import { Data } from "effect";

export type DocumentForbiddenReason =
  | "action_not_allowed"
  | "file_scope"
  | "upload_scope";

export class DocumentForbiddenError extends Data.TaggedError(
  "DocumentForbiddenError"
)<{
  readonly reason: DocumentForbiddenReason;
  readonly transient: false;
}> {}

export const documentForbiddenError = (reason: DocumentForbiddenReason) =>
  new DocumentForbiddenError({ reason, transient: false });
