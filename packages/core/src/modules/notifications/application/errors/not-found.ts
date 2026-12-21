import { Data } from "effect";

export type NotificationNotFoundReason =
  | "conversation"
  | "file"
  | "notice"
  | "notification";

export class NotificationNotFoundError extends Data.TaggedError(
  "NotificationNotFoundError"
)<{
  readonly reason: NotificationNotFoundReason;
  readonly transient: false;
}> {}

export const notificationNotFoundError = (reason: NotificationNotFoundReason) =>
  new NotificationNotFoundError({ reason, transient: false });
