import { NoticeMailer } from "@catalyst-v2/core/notifications";
import { unavailableError } from "@catalyst-v2/core/shared/errors";
import { Effect, Layer } from "effect";

import { sendMail } from "#lib/mail.server.js";

export const GmailNoticeMailer = Layer.succeed(
  NoticeMailer,
  NoticeMailer.of({
    send: (message) =>
      Effect.tryPromise({
        catch: (cause) =>
          unavailableError(
            cause instanceof Error
              ? `The email was not sent. ${cause.message}`
              : "The email was not sent."
          ),
        try: async () => await sendMail(message),
      }).pipe(Effect.as(undefined)),
  })
);
