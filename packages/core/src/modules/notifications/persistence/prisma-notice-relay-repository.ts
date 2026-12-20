import type {
  NoticeDeliveryJob,
  NoticeDeliveryOutcome,
  NoticeRelayRepositoryContract,
} from "@core/modules/notifications/application/ports/notice-relay-repository";
import { toBigIntId } from "@core/shared/keys";
import { withActiveDatabase } from "@core/shared/transaction";
import type { DatabaseClient } from "@core/shared/transaction";
import { Effect } from "effect";

import { notificationSelect } from "./notification-queries";
import { deliveryJobOf } from "./notification-row-mappers";
import { asNotificationError } from "./persistence-errors";

const claimDueJobsImpl = (
  db: DatabaseClient,
  input: { leaseExpiresAt: Date; limit: number; now: Date }
) =>
  Effect.tryPromise({
    catch: (cause) => asNotificationError(cause, "read_notice_queue"),
    try: async () => {
      await db.job.updateMany({
        data: { leaseExpiresAt: null },
        where: {
          leaseExpiresAt: { lte: input.now },
          status: "completed",
        },
      });

      const claimed = await db.$queryRaw<{ id: bigint }[]>`
        UPDATE "jobs"
        SET "status" = 'processing'::"JobStatus",
            "lease_expires_at" = ${input.leaseExpiresAt},
            "attempts" = "attempts" + 1,
            "updated_at" = ${input.now}
        WHERE "id" IN (
          SELECT "id"
          FROM "jobs"
          WHERE "job_type" = 'email_notification'::"JobType"
            AND "subject_type" = 'notification'
            AND "status" IN (
              'pending'::"JobStatus",
              'retry'::"JobStatus",
              'processing'::"JobStatus"
            )
            AND ("next_attempt_at" IS NULL OR "next_attempt_at" <= ${input.now})
            AND ("lease_expires_at" IS NULL OR "lease_expires_at" <= ${input.now})
          ORDER BY "next_attempt_at" ASC NULLS FIRST, "created_at" ASC
          LIMIT ${input.limit}
          FOR UPDATE SKIP LOCKED
        )
        RETURNING "id"
      `;

      if (claimed.length === 0) {
        return [] satisfies NoticeDeliveryJob[];
      }

      const jobs = await db.job.findMany({
        orderBy: { id: "asc" },
        select: {
          attempts: true,
          completedAt: true,
          id: true,
          idempotencyKey: true,
          lastError: true,
          leaseExpiresAt: true,
          payload: true,
          status: true,
          subjectId: true,
        },
        where: { id: { in: claimed.map((row) => row.id) } },
      });

      if (jobs.length === 0) {
        return [] satisfies NoticeDeliveryJob[];
      }

      const notifications = await db.notification.findMany({
        select: notificationSelect,
        where: { id: { in: jobs.map((job) => job.subjectId) } },
      });

      const byId = new Map(
        notifications.map((notification) => [
          String(notification.id),
          notification,
        ])
      );

      return jobs
        .map((job) => deliveryJobOf(job, byId.get(String(job.subjectId))))
        .filter((job): job is NoticeDeliveryJob => job !== null);
    },
  });

const recordJobOutcomeImpl = (
  db: DatabaseClient,
  input: NoticeDeliveryOutcome
) =>
  Effect.tryPromise({
    catch: (cause) => asNotificationError(cause, "record_notice_delivery"),
    try: async () => {
      const jobId = toBigIntId(input.id);

      if (jobId === null) {
        return;
      }

      const failed = input.status !== "completed";

      await db.job.updateMany({
        data: {
          completedAt: input.status === "completed" ? input.now : null,
          lastError: failed ? (input.error ?? "unknown") : null,
          leaseExpiresAt:
            input.status === "completed" && input.releaseLease !== true
              ? input.leaseExpiresAt
              : null,
          nextAttemptAt:
            input.status === "retry" ? (input.nextAttemptAt ?? null) : null,
          status: input.status,
        },
        where: {
          id: jobId,
          leaseExpiresAt: input.leaseExpiresAt,
          status: { in: ["processing", "completed"] },
        },
      });
    },
  }).pipe(Effect.asVoid);

export const createPrismaNoticeRelayRepository = () =>
  ({
    claimDueJobs: (input) =>
      withActiveDatabase((db) => claimDueJobsImpl(db, input)),
    recordJobOutcome: (input) =>
      withActiveDatabase((db) => recordJobOutcomeImpl(db, input)),
  }) satisfies NoticeRelayRepositoryContract;
