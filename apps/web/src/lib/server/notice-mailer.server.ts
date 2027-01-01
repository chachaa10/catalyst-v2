import {
  NoticeMailer,
  notificationUnavailableError,
} from "@catalyst-v2/core/notifications";
import { Effect, Layer } from "effect";

import type { MailDeliveryClass } from "#lib/mail.server.js";
import { MailError, classifyMailError, sendMail } from "#lib/mail.server.js";

const reasonOf = (deliveryClass: MailDeliveryClass) => {
  if (deliveryClass === "quota") {
    return "mail_quota_exceeded" as const;
  }

  if (deliveryClass === "auth") {
    return "mail_auth_failed" as const;
  }

  return "mail_delivery_failed" as const;
};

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

          const deliveryClass =
            cause instanceof MailError ? classifyMailError(cause) : "transient";

          return notificationUnavailableError({
            cause,
            detail,
            reason: reasonOf(deliveryClass),
            transient: deliveryClass === "transient",
          });
        },
        try: async () => await sendMail(message, options),
      }).pipe(Effect.as(undefined)),
  })
);
