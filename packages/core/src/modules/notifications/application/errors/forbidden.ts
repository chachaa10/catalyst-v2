import { Data } from "effect";

export type NotificationForbiddenReason =
  | "action_not_allowed"
  | "student_account_only";

export class NotificationForbiddenError extends Data.TaggedError(
  "NotificationForbiddenError"
)<{
  readonly reason: NotificationForbiddenReason;
  readonly transient: false;
}> {}

export const notificationForbiddenError = (
  reason: NotificationForbiddenReason
) => new NotificationForbiddenError({ reason, transient: false });
