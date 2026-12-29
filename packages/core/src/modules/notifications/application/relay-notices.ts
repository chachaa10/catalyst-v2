import {
  badAddressReason,
  isMessageNoticeTemplate,
  notificationAddressPattern,
  noticeLeaseExpiresAt,
  noticeMaxAttempts,
} from "@core/modules/notifications/domain/notification";
import { Effect } from "effect";

import { emailQueueRetryDecision } from "./email-queue";
import { NoticeMailer, deliveryFailureText } from "./ports/notice-mailer";
import { NoticeRelayRepository } from "./ports/notice-relay-repository";
import type {
  NoticeDeliveryJob,
  NoticeRelayRepositoryContract,
} from "./ports/notice-relay-repository";
import { inNotificationTransaction } from "./transaction";

export interface NoticeSendResult {
  readonly sent: number;

  readonly failed: number;
}

const noticeSendLimit = 50;

const reasonMaxLength = 200;

const quotaPattern = /quota|daily.?limit|rate.?limit|sending.?limit/iu;

const noticeJobBlockedReason = (input: {
  job: NoticeDeliveryJob;
  repository: NoticeRelayRepositoryContract;
}) =>
  Effect.gen(function* noticeJobBlockedReasonEffect() {
    if (isMessageNoticeTemplate(input.job.template)) {
      const authorized = yield* inNotificationTransaction(
        "read_notice_queue",
        input.repository.recipientAuthorized({
          notificationId: input.job.notificationId,
        })
      );

      if (!authorized) {
        return "recipient unavailable";
      }
    }

    if (!notificationAddressPattern.test(input.job.recipientEmail)) {
      return badAddressReason;
    }

    return null;
  });

export const relayDueNotices = Effect.fn("notifications.relayDueNotices")(
  function* relayDueNotices(input: {
    dailyLimit?: number;
    limit?: number;
    now: Date;
  }) {
    const repository = yield* NoticeRelayRepository;
    const mailer = yield* NoticeMailer;
    const { now } = input;
    const leaseExpiresAt = noticeLeaseExpiresAt(now);

    const claimInput: Parameters<
      NoticeRelayRepositoryContract["claimDueJobs"]
    >[0] = {
      leaseExpiresAt,
      limit: Math.min(
        Math.max(input.limit ?? noticeSendLimit, 1),
        noticeSendLimit
      ),
      now,
    };

    if (input.dailyLimit !== undefined) {
      claimInput.dailyLimit = input.dailyLimit;
    }

    const jobs = yield* inNotificationTransaction(
      "read_notice_queue",
      repository.claimDueJobs(claimInput)
    );

    let sent = 0;
    let failed = 0;

    for (const [index, job] of jobs.entries()) {
      const blockedReason = yield* noticeJobBlockedReason({ job, repository });

      if (blockedReason !== null) {
        yield* inNotificationTransaction(
          "record_notice_delivery",
          repository.recordJobOutcome({
            error: blockedReason,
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
            onFailure: (error) => {
              const errorText = deliveryFailureText(error);

              return {
                error: errorText.slice(0, reasonMaxLength),
                ok: false,
                quota:
                  error.reason === "mail_quota_exceeded" ||
                  quotaPattern.test(errorText),
                transient: error.transient,
              } as const;
            },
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

      if (outcome.quota) {
        const decision = emailQueueRetryDecision({
          attempt: job.attempts,
          maxAttempts: noticeMaxAttempts,
          now,
          outcome: "quota",
          retryClass: "notice",
        });

        yield* inNotificationTransaction(
          "record_notice_delivery",
          repository.recordJobOutcome({
            error: "quota",
            id: job.id,
            leaseExpiresAt: job.leaseExpiresAt,
            nextAttemptAt: decision.nextAttemptAt,
            now,
            status: decision.status,
          })
        );

        const remaining = jobs
          .slice(index + 1)
          .map((remainingJob) => remainingJob.id);

        if (remaining.length > 0) {
          yield* inNotificationTransaction(
            "record_notice_delivery",
            repository.releaseClaimed({
              ids: remaining,
              leaseExpiresAt,
              now,
            })
          );
        }

        failed += 1;
        break;
      }

      const decision = emailQueueRetryDecision({
        attempt: job.attempts,
        maxAttempts: noticeMaxAttempts,
        now,
        outcome: outcome.transient ? "transient" : "failed",
        retryClass: "notice",
      });

      yield* inNotificationTransaction(
        "record_notice_delivery",
        repository.recordJobOutcome({
          error: outcome.error,
          id: job.id,
          leaseExpiresAt: job.leaseExpiresAt,
          nextAttemptAt: decision.nextAttemptAt,
          now,
          status: decision.status,
        })
      );
      failed += 1;
    }

    return { failed, sent } satisfies NoticeSendResult;
  }
);
