import {
  badAddressReason,
  notificationAddressPattern,
} from "@core/modules/notifications/domain/notification";
import { Effect } from "effect";

import { NoticeMailer } from "./ports/notice-mailer";
import { NoticeOutboxRepository } from "./ports/notice-outbox-repository";
import { NoticeReadsRepository } from "./ports/notice-reads-repository";
import { inNotificationTransaction } from "./transaction";

export interface NoticeSendResult {
  readonly sent: number;

  readonly failed: number;
}

const noticeSendLimit = 50;

const reasonMaxLength = 200;

export const sendQueuedNotices = Effect.fn("notifications.sendQueuedNotices")(
  function* sendQueuedNotices(input: { limit?: number; now: Date }) {
    const repository = yield* NoticeOutboxRepository;
    const reads = yield* NoticeReadsRepository;
    const mailer = yield* NoticeMailer;

    const rows = yield* reads.listNotifications({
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
        yield* inNotificationTransaction(
          "record_notice_delivery",
          repository.recordDelivery({
            error: badAddressReason,
            id: row.id,
            now: input.now,
            status: "failed",
          })
        );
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
                error: (error.detail ?? error.reason).slice(0, reasonMaxLength),
                ok: false,
              }) as const,
            onSuccess: () => ({ ok: true }) as const,
          })
        );

      if (outcome.ok) {
        yield* inNotificationTransaction(
          "record_notice_delivery",
          repository.recordDelivery({
            id: row.id,
            now: input.now,
            status: "sent",
          })
        );
        sent += 1;
      } else {
        yield* inNotificationTransaction(
          "record_notice_delivery",
          repository.recordDelivery({
            error: outcome.error,
            id: row.id,
            now: input.now,
            status: "failed",
          })
        );
        failed += 1;
      }
    }

    return { failed, sent } satisfies NoticeSendResult;
  }
);
