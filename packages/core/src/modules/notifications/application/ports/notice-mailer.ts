import type { NotificationUnavailableError } from "@core/modules/notifications/application/notification-errors";
import { Context } from "effect";
import type { Effect } from "effect";

export interface NoticeMessage {
  readonly subject: string;
  readonly text: string;
  readonly to: string;
}

export interface NoticeSendOptions {
  readonly idempotencyKey?: string;
}

export interface NoticeMailerContract {
  readonly send: (
    message: NoticeMessage,
    options?: NoticeSendOptions
  ) => Effect.Effect<void, NotificationUnavailableError>;
}

export class NoticeMailer extends Context.Service<
  NoticeMailer,
  NoticeMailerContract
>()("catalyst-v2/notifications/NoticeMailer") {}

export const deliveryFailureText = (error: NotificationUnavailableError) =>
  error.reason === "mail_auth_failed"
    ? error.reason
    : (error.detail ?? error.reason);
