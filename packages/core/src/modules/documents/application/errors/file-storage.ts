import { Data } from "effect";

export type FileStorageFailureReason =
  | "storage_not_configured"
  | "storage_failed"
  | "storage_quota_exceeded"
  | "storage_timeout";

export class FileStorageError extends Data.TaggedError("FileStorageError")<{
  readonly cause?: unknown;
  readonly detail?: string | undefined;
  readonly reason: FileStorageFailureReason;
  readonly transient: boolean;
}> {}

export const fileStorageError = (input: {
  readonly cause?: unknown;
  readonly detail?: string | undefined;
  readonly reason: FileStorageFailureReason;
  readonly transient: boolean;
}) =>
  new FileStorageError({
    cause: input.cause,
    detail: input.detail,
    reason: input.reason,
    transient: input.transient,
  });
