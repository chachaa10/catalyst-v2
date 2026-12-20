import { Data } from "effect";

export type NotificationConflictReason =
  | "conversation_closed"
  | "conversation_archived"
  | "message_save_conflict"
  | "notice_not_failed";

export class NotificationConflictError extends Data.TaggedError(
  "NotificationConflictError"
)<{
  readonly reason: NotificationConflictReason;
  readonly transient: false;
}> {}

export const notificationConflictError = (reason: NotificationConflictReason) =>
  new NotificationConflictError({ reason, transient: false });
