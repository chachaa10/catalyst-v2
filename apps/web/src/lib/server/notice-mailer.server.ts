import {
  NoticeMailer,
  notificationUnavailableError,
} from "@catalyst-v2/core/notifications";
import { Effect, Layer } from "effect";

import { MailError, sendMail } from "#lib/mail.server.js";

export const GmailNoticeMailer = Layer.succeed(
  NoticeMailer,
  NoticeMailer.of({
    send: (message, options) =>
      Effect.tryPromise({
        catch: (cause) => {
          const detail =
            cause instanceof Error && cause.message.length > 0
              ? cause.message
              : undefined;

          return notificationUnavailableError({
            cause,
            detail,
            reason: "mail_delivery_failed",
            transient: cause instanceof MailError ? cause.retryable : true,
          });
        },
        try: async () => await sendMail(message, options),
      }).pipe(Effect.as(undefined)),
  })
);
