import { Effect } from "effect";

import {
  badAddressReason,
  notificationAddressPattern,
} from "../domain/notification";
import { NoticeMailer } from "./ports/notice-mailer";
import { NotificationsRepository } from "./ports/notifications-repository";

export interface NoticeSendResult {
  /** Rows that the transport accepted. */
  readonly sent: number;
  /** Rows that the transport refused, or that hold a bad address. */
  readonly failed: number;
}

/**
 * Send the queued notices through the email transport.
 *
 * A bad address is not retried: the row turns failed with the reason, and the
 * resend control shows it. A transport failure keeps the message in the row,
 * so the Admin reads why the send stopped.
 */
/** One daily run sends this many notices. The rest wait for the next run. */
const noticeSendLimit = 50;

/** The row keeps a short reason. The server keeps the full reply. */
const reasonMaxLength = 200;

export const sendQueuedNotices = Effect.fn("notifications.sendQueuedNotices")(
  function* sendQueuedNotices(input: { limit?: number; now: Date }) {
    const repository = yield* NotificationsRepository;
    const mailer = yield* NoticeMailer;
    const rows = yield* repository.listNotifications({
      limit: Math.min(
        Math.max(input.limit ?? noticeSendLimit, 1),
        noticeSendLimit
      ),
      status: "queued",
    });

    let sent = 0;
    let failed = 0;

    for (const row of rows) {
      if (!notificationAddressPattern.test(row.recipientEmail)) {
        yield* repository.recordDelivery({
          error: badAddressReason,
          id: row.id,
          now: input.now,
          status: "failed",
        });
        failed += 1;
        continue;
      }

      const outcome = yield* mailer
        .send({
          subject: row.subject,
          text: row.body,
          to: row.recipientEmail,
        })
        .pipe(
          Effect.match({
            onFailure: (error) =>
              ({
                error: error.message.slice(0, reasonMaxLength),
                ok: false,
              }) as const,
            onSuccess: () => ({ ok: true }) as const,
          })
        );

      if (outcome.ok) {
        yield* repository.recordDelivery({
          id: row.id,
          now: input.now,
          status: "sent",
        });
        sent += 1;
      } else {
        yield* repository.recordDelivery({
          error: outcome.error,
          id: row.id,
          now: input.now,
          status: "failed",
        });
        failed += 1;
      }
    }

    return { failed, sent } satisfies NoticeSendResult;
  }
);
