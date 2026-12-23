import type { EmailQueueJobRecord } from "@core/modules/notifications/application/ports/email-queue-repository";
import type {
  NoticeDeliveryJob,
  NoticeRelayRepositoryContract,
} from "@core/modules/notifications/application/ports/notice-relay-repository";
import { noticeMaxAttempts } from "@core/modules/notifications/domain/notification";
import { toBigIntId } from "@core/shared/keys";
import { liftRowResult } from "@core/shared/persistence-row";
import type { RowDecodeError } from "@core/shared/persistence-row";
import { withActiveDatabase } from "@core/shared/transaction";
import { Effect, Result, Schema } from "effect";

import { notificationSelect } from "./notification-queries";
import type { NotificationRecord } from "./notification-queries";
import {
  jobPayloadSchema,
  notificationRowRecordSchema,
} from "./notification-row-schemas";
import { asNotificationError } from "./persistence-errors";
import { createPrismaEmailQueueRepository } from "./prisma-email-queue-repository";

const decode = <A>(result: Result.Result<A, RowDecodeError>) =>
  liftRowResult(result, (cause) =>
    asNotificationError(cause, "read_notice_queue")
  );

const deliveryJobOf = (
  job: EmailQueueJobRecord,
  notification: NotificationRecord | undefined
) => {
  if (notification === undefined) {
    return Result.succeed(null);
  }

  return Result.flatMap(
    Result.all({
      notification: Schema.decodeResult(notificationRowRecordSchema)(
        notification
      ),
      payload: Schema.decodeUnknownResult(jobPayloadSchema)(job.payload),
    }),
    ({ notification: row, payload }) => {
      if (job.leaseExpiresAt === null) {
        return Result.succeed(null);
      }

      const recipientEmail = payload.recipientEmail ?? "";

      return Result.succeed({
        attempts: job.attempts,
        body: row.body ?? "",
        id: String(job.id),
        idempotencyKey:
          job.idempotencyKey ??
          `notification:${row.slug}:delivery:${String(job.id)}`,
        leaseExpiresAt: job.leaseExpiresAt,
        recipientEmail:
          recipientEmail.length > 0 ? recipientEmail : row.recipient.email,
        subject: row.title,
      } satisfies NoticeDeliveryJob);
    }
  );
};

interface NoticeOutcomeDraft {
  jobId: bigint;
  lastError?: string | null;
  leaseExpiresAt: Date;
  nextAttemptAt?: Date | null;
  now: Date;
  releaseLease?: boolean;
  status: "completed" | "failed" | "retry";
}

const queueRepository = createPrismaEmailQueueRepository();

export const createPrismaNoticeRelayRepository = () =>
  ({
    claimDueJobs: (input) =>
      withActiveDatabase((db) =>
        Effect.gen(function* claimNoticeJobs() {
          const dailyLimit = yield* queueRepository.resolveDailyLimit(
            input.dailyLimit
          );

          const jobs = yield* queueRepository.claimDueJobs({
            dailyLimit,
            leaseExpiresAt: input.leaseExpiresAt,
            limit: input.limit,
            maxAttempts: noticeMaxAttempts,
            now: input.now,
            subjectTypes: ["notification"],
          });

          if (jobs.length === 0) {
            return [] satisfies NoticeDeliveryJob[];
          }

          const notifications = yield* Effect.tryPromise({
            catch: (cause) => asNotificationError(cause, "read_notice_queue"),
            try: async () =>
              await db.notification.findMany({
                select: notificationSelect,
                where: {
                  id: { in: jobs.map((job) => job.subjectId) },
                },
              }),
          });

          const byId = new Map(
            notifications.map((notification) => [
              String(notification.id),
              notification,
            ])
          );

          const decoded = yield* decode(
            Result.all(
              jobs.map((job) =>
                deliveryJobOf(job, byId.get(String(job.subjectId)))
              )
            )
          );

          return decoded.filter(
            (job): job is NoticeDeliveryJob => job !== null
          );
        })
      ),
    recordJobOutcome: (input) => {
      const jobId = toBigIntId(input.id);

      if (jobId === null) {
        return Effect.void;
      }

      const outcome: NoticeOutcomeDraft = {
        jobId,
        leaseExpiresAt: input.leaseExpiresAt,
        now: input.now,
        status: input.status,
      };

      if (input.error !== undefined) {
        outcome.lastError = input.error;
      }

      if (input.nextAttemptAt !== undefined) {
        outcome.nextAttemptAt = input.nextAttemptAt;
      }

      if (input.releaseLease !== undefined) {
        outcome.releaseLease = input.releaseLease;
      }

      return queueRepository.recordOutcome(outcome).pipe(Effect.asVoid);
    },
    releaseClaimed: (input) => {
      const ids = input.ids
        .map((id) => toBigIntId(id))
        .filter((id): id is bigint => id !== null);

      return queueRepository.releaseClaimed({
        ids,
        leaseExpiresAt: input.leaseExpiresAt,
        now: input.now,
      });
    },
  }) satisfies NoticeRelayRepositoryContract;
