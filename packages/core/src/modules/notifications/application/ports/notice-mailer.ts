import type { NotificationUnavailableError } from "@core/modules/notifications/application/notification-errors";
import { Context } from "effect";
import type { Effect } from "effect";

export interface NoticeMessage {
  readonly subject: string;
  readonly text: string;
  readonly to: string;
}

export interface NoticeMailerContract {
  readonly send: (
    message: NoticeMessage
  ) => Effect.Effect<void, NotificationUnavailableError>;
}

export class NoticeMailer extends Context.Service<
  NoticeMailer,
  NoticeMailerContract
>()("catalyst-v2/notifications/NoticeMailer") {}
