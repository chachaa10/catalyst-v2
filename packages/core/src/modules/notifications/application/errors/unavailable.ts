import { Data } from "effect";

export type NotificationUnavailableReason =
  | "mailer_not_configured"
  | "mail_auth_failed"
  | "mail_delivery_failed"
  | "mail_quota_exceeded";

export class NotificationUnavailableError extends Data.TaggedError(
  "NotificationUnavailableError"
)<{
  readonly cause?: unknown;
  readonly detail?: string | undefined;
  readonly reason: NotificationUnavailableReason;
  readonly transient: boolean;
}> {}

export const notificationUnavailableError = (input: {
  readonly cause?: unknown;
  readonly detail?: string | undefined;
  readonly reason: NotificationUnavailableReason;
  readonly transient: boolean;
}) =>
  new NotificationUnavailableError({
    cause: input.cause,
    detail: input.detail,
    reason: input.reason,
    transient: input.transient,
  });
