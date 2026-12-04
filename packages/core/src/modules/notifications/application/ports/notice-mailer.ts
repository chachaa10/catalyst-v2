import type { AppError } from "@core/shared/errors";
import { Context } from "effect";
import type { Effect } from "effect";

export interface NoticeMessage {
  readonly subject: string;
  readonly text: string;
  readonly to: string;
}

export interface NoticeMailerContract {
  readonly send: (message: NoticeMessage) => Effect.Effect<void, AppError>;
}

export class NoticeMailer extends Context.Service<
  NoticeMailer,
  NoticeMailerContract
>()("catalyst-v2/notifications/NoticeMailer") {}
