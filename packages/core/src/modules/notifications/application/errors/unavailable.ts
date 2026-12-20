import { Data } from "effect";

export type NotificationUnavailableReason =
  | "mailer_not_configured"
  | "mail_delivery_failed";

export class NotificationUnavailableError extends Data.TaggedError(
  "NotificationUnavailableError"
)<{
  readonly detail?: string | undefined;
  readonly reason: NotificationUnavailableReason;
  readonly transient: boolean;
}> {}

export const notificationUnavailableError = (input: {
  readonly detail?: string | undefined;
  readonly reason: NotificationUnavailableReason;
  readonly transient: boolean;
}) =>
  new NotificationUnavailableError({
    detail: input.detail,
    reason: input.reason,
    transient: input.transient,
  });
