import {
  badAddressReason,
  notificationAddressPattern,
  noticeLeaseExpiresAt,
  noticeMaxAttempts,
  noticeRetryAt,
} from "@core/modules/notifications/domain/notification";
import { Effect } from "effect";

import { NoticeMailer } from "./ports/notice-mailer";
import { NoticeRelayRepository } from "./ports/notice-relay-repository";
import { inNotificationTransaction } from "./transaction";

export interface NoticeSendResult {
  readonly sent: number;

  readonly failed: number;
}

const noticeSendLimit = 50;

const reasonMaxLength = 200;

export const relayDueNotices = Effect.fn("notifications.relayDueNotices")(
  function* relayDueNotices(input: { limit?: number; now: Date }) {
    const repository = yield* NoticeRelayRepository;
    const mailer = yield* NoticeMailer;
    const { now } = input;
    const leaseExpiresAt = noticeLeaseExpiresAt(now);

    const jobs = yield* inNotificationTransaction(
      "read_notice_queue",
      repository.claimDueJobs({
        leaseExpiresAt,
        limit: Math.min(
          Math.max(input.limit ?? noticeSendLimit, 1),
          noticeSendLimit
        ),
        now,
      })
    );

    let sent = 0;
    let failed = 0;

    for (const job of jobs) {
      if (!notificationAddressPattern.test(job.recipientEmail)) {
        yield* inNotificationTransaction(
          "record_notice_delivery",
          repository.recordJobOutcome({
            error: badAddressReason,
            id: job.id,
            leaseExpiresAt: job.leaseExpiresAt,
            nextAttemptAt: null,
            now,
            status: "failed",
          })
        );
        failed += 1;
        continue;
      }

      yield* inNotificationTransaction(
        "record_notice_delivery",
        repository.recordJobOutcome({
          id: job.id,
          leaseExpiresAt: job.leaseExpiresAt,
          nextAttemptAt: null,
          now,
          status: "completed",
        })
      );

      const outcome = yield* mailer
        .send(
          {
            subject: job.subject,
            text: job.body,
            to: job.recipientEmail,
          },
          { idempotencyKey: job.idempotencyKey }
        )
        .pipe(
          Effect.match({
            onFailure: (error) =>
              ({
                error: (error.detail ?? error.reason).slice(0, reasonMaxLength),
                ok: false,
                transient: error.transient,
              }) as const,
            onSuccess: () => ({ ok: true }) as const,
          })
        );

      if (outcome.ok) {
        yield* inNotificationTransaction(
          "record_notice_delivery",
          repository.recordJobOutcome({
            id: job.id,
            leaseExpiresAt: job.leaseExpiresAt,
            nextAttemptAt: null,
            now,
            releaseLease: true,
            status: "completed",
          })
        );
        sent += 1;
        continue;
      }

      if (outcome.transient && job.attempts < noticeMaxAttempts) {
        yield* inNotificationTransaction(
          "record_notice_delivery",
          repository.recordJobOutcome({
            error: outcome.error,
            id: job.id,
            leaseExpiresAt: job.leaseExpiresAt,
            nextAttemptAt: noticeRetryAt({ attempt: job.attempts, now }),
            now,
            status: "retry",
          })
        );
        failed += 1;
        continue;
      }

      yield* inNotificationTransaction(
        "record_notice_delivery",
        repository.recordJobOutcome({
          error: outcome.error,
          id: job.id,
          leaseExpiresAt: job.leaseExpiresAt,
          nextAttemptAt: null,
          now,
          status: "failed",
        })
      );
      failed += 1;
    }

    return { failed, sent } satisfies NoticeSendResult;
  }
);
