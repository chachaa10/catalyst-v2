import { Context } from "effect";
import type { Effect } from "effect";

import type { AppError } from "../../../../shared/errors";

/** One plain-text notice email. The body holds no personal document. */
export interface NoticeMessage {
  readonly subject: string;
  readonly text: string;
  readonly to: string;
}

/**
 * The email transport. The web layer provides the Gmail SMTP client.
 * The core keeps the state machine and never opens a socket.
 */
export interface NoticeMailerShape {
  readonly send: (message: NoticeMessage) => Effect.Effect<void, AppError>;
}

export class NoticeMailer extends Context.Service<
  NoticeMailer,
  NoticeMailerShape
>()("catalyst-v2/notifications/NoticeMailer") {}
