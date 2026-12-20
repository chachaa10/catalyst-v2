import { Data } from "effect";

export type DocumentNotFoundReason = "file" | "student_record";

export class DocumentNotFoundError extends Data.TaggedError(
  "DocumentNotFoundError"
)<{
  readonly reason: DocumentNotFoundReason;
  readonly transient: false;
}> {}

export const documentNotFoundError = (reason: DocumentNotFoundReason) =>
  new DocumentNotFoundError({ reason, transient: false });
