import { randomUUID } from "node:crypto";

import type { AuditInput } from "@core/modules/audit/audit.public";
import {
  notificationConflictError,
  notificationNotFoundError,
  notificationValidationError,
} from "@core/modules/notifications/application/notification-errors";
import type {
  NoticeOutboxEvent,
  NoticeOutboxRepositoryContract,
  PendingNotification,
  TransactionalEmailJobInput,
} from "@core/modules/notifications/application/ports/notice-outbox-repository";
import type { NoticeOutboxPayload } from "@core/modules/notifications/domain/notification";
import {
  canRetryNotice,
  noticeContentOf,
  notificationStatusForJob,
} from "@core/modules/notifications/domain/notification";
import { toBigIntId } from "@core/shared/keys";
import { liftRowResult } from "@core/shared/persistence-row";
import type { RowDecodeError } from "@core/shared/persistence-row";
import { withActiveDatabase } from "@core/shared/transaction";
import type { DatabaseClient } from "@core/shared/transaction";
import { Effect, Result } from "effect";

import {
  findNotification,
  jobSelect,
  jobsByNotification,
  notificationSelect,
} from "./notification-queries";
import type { JobRecord, NotificationRecord } from "./notification-queries";
import {
  notificationRowOf,
  outboxEventOf,
  templateOfJob,
  variablesOfJobPayload,
} from "./notification-row-mappers";
import { asNotificationError } from "./persistence-errors";
import { appendNoticeOutbox } from "./prisma-notice-outbox";

type NotificationDatabaseReason = Parameters<typeof asNotificationError>[1];

const dbCall = <A>(reason: NotificationDatabaseReason, run: () => Promise<A>) =>
  Effect.tryPromise({
    catch: (cause) => asNotificationError(cause, reason),
    try: run,
  });

const decode = <A>(
  reason: NotificationDatabaseReason,
  result: Result.Result<A, RowDecodeError>
) => liftRowResult(result, (cause) => asNotificationError(cause, reason));

const requireRow = (client: DatabaseClient, id: string) =>
  Effect.gen(function* requireRowEffect() {
    const record = yield* dbCall(
      "read_notices",
      async () => await findNotification(client, id)
    );

    if (record === null) {
      return yield* notificationNotFoundError("notice");
    }

    const jobs = yield* dbCall(
      "read_notices",
      async () => await jobsByNotification(client, [record.id])
    );

    const job = jobs.get(String(record.id)) ?? null;

    return yield* decode("read_notices", notificationRowOf(record, job));
  });

const createJobFor = (
  client: DatabaseClient,
  notification: Pick<NotificationRecord, "id" | "slug">,
  input: { template: string; variables: Record<string, string> }
) =>
  dbCall(
    "create_notice",
    async () =>
      await client.job.create({
        data: {
          idempotencyKey: `notification:${notification.slug}:${randomUUID()}`,
          jobType: "email_notification",
          nextAttemptAt: new Date(),
          payload: { template: input.template, variables: input.variables },
          status: "pending",
          subjectId: notification.id,
          subjectSlug: notification.slug,
          subjectType: "notification",
        },
        select: jobSelect,
      })
  );

const createNotificationRow = (
  client: DatabaseClient,
  input: PendingNotification
) =>
  Effect.gen(function* createNotificationRowEffect() {
    const recipientId = toBigIntId(input.userId);

    if (recipientId === null) {
      return yield* notificationValidationError("notice_recipient_invalid");
    }

    const content = noticeContentOf({
      template: input.template,
      variables: input.variables,
    });

    const notification = yield* dbCall(
      "create_notice",
      async () =>
        await client.notification.create({
          data: {
            body: content.body,
            notificationType: content.notificationType,
            recipientId,
            slug: randomUUID(),
            subjectSlug: input.relatedId,
            subjectType: input.relatedType,
            title: content.title,
          },
          select: notificationSelect,
        })
    );

    if (input.sendEmail !== false) {
      yield* createJobFor(client, notification, input);
    }

    return { ...notification, recipient: { email: input.recipientEmail } };
  });

const claimOutboxEventsImpl = (
  db: DatabaseClient,
  input: { limit: number; now: Date }
) => {
  const leaseExpiresAt = new Date(input.now.getTime() + 5 * 60_000);

  return Effect.gen(function* claimOutboxEventsEffect() {
    const jobs = yield* dbCall("read_notice_queue", async () => {
      const claimed = await db.$queryRaw<{ id: bigint }[]>`
        UPDATE "jobs"
        SET "status" = 'processing'::"JobStatus",
            "lease_expires_at" = ${leaseExpiresAt},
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
          ORDER BY "created_at" ASC, "id" ASC
          LIMIT ${input.limit}
          FOR UPDATE SKIP LOCKED
        )
        RETURNING "id"
      `;

      if (claimed.length === 0) {
        return [];
      }

      return await db.job.findMany({
        orderBy: [{ createdAt: "asc" }, { id: "asc" }],
        select: { ...jobSelect, subjectId: true },
        take: input.limit,
        where: { id: { in: claimed.map((row) => row.id) } },
      });
    });

    if (jobs.length === 0) {
      return [] satisfies NoticeOutboxEvent[];
    }

    const notifications = yield* dbCall(
      "read_notice_queue",
      async () =>
        await db.notification.findMany({
          select: notificationSelect,
          where: { id: { in: jobs.map((job) => job.subjectId) } },
        })
    );

    const byId = new Map(notifications.map((row) => [String(row.id), row]));
    const events: NoticeOutboxEvent[] = [];

    for (const job of jobs) {
      const event = yield* decode(
        "read_notice_queue",
        outboxEventOf(job, byId.get(String(job.subjectId)))
      );

      if (event !== null) {
        events.push(event);
      }
    }

    return events;
  });
};

const completeOutboxEventImpl = (db: DatabaseClient, id: string) =>
  Effect.gen(function* completeOutboxEventEffect() {
    const jobId = toBigIntId(id);

    if (jobId === null) {
      return;
    }

    yield* dbCall(
      "close_notice_event",
      async () =>
        await db.job.updateMany({
          data: { leaseExpiresAt: null, status: "pending" },
          where: {
            id: jobId,
            jobType: "email_notification",
            leaseExpiresAt: { not: null },
            status: "processing",
          },
        })
    );
  });

const createNotificationImpl = (
  db: DatabaseClient,
  input: PendingNotification
) =>
  Effect.gen(function* createNotificationEffect() {
    const recipientId = toBigIntId(input.userId);

    if (recipientId === null) {
      return yield* notificationValidationError("notice_recipient_invalid");
    }

    const content = noticeContentOf({
      template: input.template,
      variables: input.variables,
    });

    const lockKey = `notice-dedupe:${String(recipientId)}:${input.relatedType ?? ""}:${input.relatedId ?? ""}:${content.title}:${content.body}`;

    yield* dbCall(
      "create_notice",
      async () =>
        await db.$executeRaw`SELECT pg_advisory_xact_lock(hashtext('catalyst-notice-dedupe'), hashtext(${lockKey}))`
    );

    const existing = yield* dbCall(
      "create_notice",
      async () =>
        await db.notification.findFirst({
          orderBy: { createdAt: "desc" },
          select: notificationSelect,
          where: {
            body: content.body,
            recipientId,
            subjectSlug: input.relatedId,
            subjectType: input.relatedType,
            title: content.title,
          },
        })
    );

    if (existing !== null) {
      const jobs = yield* dbCall(
        "create_notice",
        async () => await jobsByNotification(db, [existing.id])
      );

      return yield* decode(
        "create_notice",
        notificationRowOf(existing, jobs.get(String(existing.id)) ?? null)
      );
    }

    const notification = yield* createNotificationRow(db, input);

    return yield* decode(
      "create_notice",
      notificationRowOf(notification, null)
    );
  });

const enqueueNoticeImpl = (
  db: DatabaseClient,
  input: {
    availableAt: Date;
    payload: NoticeOutboxPayload;
  }
) =>
  dbCall(
    "queue_notice",
    async () =>
      await appendNoticeOutbox(db, {
        availableAt: input.availableAt,
        payload: input.payload,
      })
  );

const enqueueTransactionalEmailImpl = (
  db: DatabaseClient,
  input: TransactionalEmailJobInput
) =>
  dbCall("queue_notice", async () => {
    const idempotencyKey = input.idempotencyKey ?? `email:${randomUUID()}`;
    const userId = toBigIntId(input.userId ?? null) ?? 0n;

    const job = await db.job.create({
      data: {
        idempotencyKey,
        jobType: "email_notification",
        nextAttemptAt: input.availableAt ?? new Date(),
        payload: {
          category: "authentication",
          recipientEmail: input.to,
          subject: input.subject,
          text: input.text,
        },
        status: "pending",
        subjectId: userId,
        subjectSlug: null,
        subjectType: input.subjectType,
      },
      select: { id: true },
    });

    return { id: String(job.id) };
  });

const createDeliveryJob = (
  client: DatabaseClient,
  notification: NotificationRecord,
  input: { error?: string | null; now: Date },
  failed: boolean
) =>
  dbCall(
    "record_notice_delivery",
    async () =>
      await client.job.create({
        data: {
          attempts: 1,
          completedAt: failed ? null : input.now,
          idempotencyKey: `notification:${notification.slug}:delivery:${randomUUID()}`,
          jobType: "email_notification",
          lastError: failed ? (input.error ?? "unknown") : null,
          payload: { template: notification.notificationType },
          status: failed ? "failed" : "completed",
          subjectId: notification.id,
          subjectSlug: notification.slug,
          subjectType: "notification",
        },
      })
  );

const updateDeliveryJob = (
  client: DatabaseClient,
  job: JobRecord,
  input: { error?: string | null; now: Date },
  failed: boolean
) =>
  dbCall(
    "record_notice_delivery",
    async () =>
      await client.job.updateMany({
        data: {
          attempts: { increment: 1 },
          completedAt: failed ? null : input.now,
          lastError: failed ? (input.error ?? "unknown") : null,
          leaseExpiresAt: null,
          status: failed ? "failed" : "completed",
        },
        where: {
          id: job.id,
          leaseExpiresAt: job.leaseExpiresAt,
          status: { in: ["pending", "processing", "retry"] },
        },
      })
  );

const recordDeliveryImpl = (
  db: DatabaseClient,
  input: {
    error?: string | null;
    id: string;
    now: Date;
    status: "failed" | "sent";
  }
) =>
  Effect.gen(function* recordDeliveryEffect() {
    const current = yield* dbCall(
      "record_notice_delivery",
      async () => await findNotification(db, input.id)
    );

    if (current === null) {
      return yield* notificationNotFoundError("notice");
    }

    const jobs = yield* dbCall(
      "record_notice_delivery",
      async () => await jobsByNotification(db, [current.id])
    );

    const job = jobs.get(String(current.id)) ?? null;
    const failed = input.status === "failed";

    yield* job === null
      ? createDeliveryJob(db, current, input, failed)
      : updateDeliveryJob(db, job, input, failed);

    return yield* requireRow(db, current.slug);
  });

const retryNotificationImpl = (
  db: DatabaseClient,
  input: {
    actorId: string;
    actorRole: string;
    id: string;
    now: Date;
  }
) =>
  Effect.gen(function* retryNotificationEffect() {
    const current = yield* dbCall(
      "resend_notice",
      async () => await findNotification(db, input.id)
    );

    if (current === null) {
      return yield* notificationNotFoundError("notice");
    }

    const jobs = yield* dbCall(
      "resend_notice",
      async () => await jobsByNotification(db, [current.id])
    );

    const job = jobs.get(String(current.id)) ?? null;

    const status =
      job === null ? "queued" : notificationStatusForJob(job.status);

    if (!canRetryNotice(status)) {
      return yield* notificationConflictError("notice_not_failed");
    }

    const noticeInput = yield* decode(
      "resend_notice",
      Result.all({
        template: templateOfJob(job, current.notificationType),
        variables: variablesOfJobPayload(job?.payload),
      })
    );

    const copied = yield* dbCall(
      "resend_notice",
      async () =>
        await db.notification.create({
          data: {
            body: current.body,
            notificationType: current.notificationType,
            recipientId: current.recipientId,
            slug: randomUUID(),
            subjectSlug: current.subjectSlug,
            subjectType: current.subjectType,
            title: current.title,
          },
          select: notificationSelect,
        })
    );

    yield* createJobFor(db, copied, noticeInput);

    const auditEvents: AuditInput[] = [
      {
        action: "notice.resend",
        actorId: input.actorId,
        actorRole: input.actorRole,
        metadata: { noticeId: copied.slug, previousNoticeId: current.slug },
        outcome: "done",
        targetId: String(current.recipientId),
        targetType: "user",
      },
    ];

    const refreshed = yield* dbCall(
      "resend_notice",
      async () => await jobsByNotification(db, [copied.id])
    );

    const notice = yield* decode(
      "resend_notice",
      notificationRowOf(copied, refreshed.get(String(copied.id)) ?? null)
    );

    return { auditEvents, notice };
  });

export const createPrismaNoticeOutboxRepository = () =>
  ({
    claimOutboxEvents: (input) =>
      withActiveDatabase((db) => claimOutboxEventsImpl(db, input)),
    completeOutboxEvent: (id) =>
      withActiveDatabase((db) => completeOutboxEventImpl(db, id)),
    createNotification: (input) =>
      withActiveDatabase((db) => createNotificationImpl(db, input)),
    enqueueNotice: (input) =>
      withActiveDatabase((db) => enqueueNoticeImpl(db, input)),
    enqueueTransactionalEmail: (input) =>
      withActiveDatabase((db) => enqueueTransactionalEmailImpl(db, input)),
    recordDelivery: (input) =>
      withActiveDatabase((db) => recordDeliveryImpl(db, input)),
    retryNotification: (input) =>
      withActiveDatabase((db) => retryNotificationImpl(db, input)),
  }) satisfies NoticeOutboxRepositoryContract;
