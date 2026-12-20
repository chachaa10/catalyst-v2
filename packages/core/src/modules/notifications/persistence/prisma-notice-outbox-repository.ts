import { randomUUID } from "node:crypto";

import { appendAuditRow } from "@core/modules/audit/audit.public";
import {
  notificationConflictError,
  notificationNotFoundError,
  notificationValidationError,
} from "@core/modules/notifications/application/notification-errors";
import type {
  NoticeOutboxEvent,
  NoticeOutboxRepositoryContract,
  PendingNotification,
} from "@core/modules/notifications/application/ports/notice-outbox-repository";
import type { NoticeOutboxPayload } from "@core/modules/notifications/domain/notification";
import {
  canRetryNotice,
  noticeContentOf,
  notificationStatusForJob,
} from "@core/modules/notifications/domain/notification";
import { toBigIntId } from "@core/shared/keys";
import { withActiveDatabase } from "@core/shared/transaction";
import type { DatabaseClient } from "@core/shared/transaction";
import { Effect } from "effect";

import {
  findNotification,
  jobSelect,
  jobsByNotification,
  notificationSelect,
} from "./notification-queries";
import type {
  JobRecord,
  JobRecordWithSubject,
  NotificationRecord,
} from "./notification-queries";
import {
  notificationRowOf,
  outboxEventOf,
  templateOfJob,
  variablesOfJobPayload,
} from "./notification-row-mappers";
import { asNotificationError } from "./persistence-errors";
import { appendNoticeOutbox } from "./prisma-notice-outbox";

type TxClient = DatabaseClient;

const requireRow = async (client: TxClient, id: string) => {
  const record = await findNotification(client, id);

  if (record === null) {
    throw notificationNotFoundError("notice");
  }

  const jobs = await jobsByNotification(client, [record.id]);
  const job = jobs.get(String(record.id)) ?? null;

  return notificationRowOf(record, job);
};

const latestJobFor = async (client: TxClient, notificationId: bigint) => {
  const jobs = await jobsByNotification(client, [notificationId]);

  return jobs.get(String(notificationId)) ?? null;
};

const createJobFor = async (
  client: TxClient,
  notification: Pick<NotificationRecord, "id" | "slug">,
  input: { template: string; variables: Record<string, string> }
) =>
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
  });

const createNotificationRow = async (
  client: TxClient,
  input: PendingNotification
) => {
  const recipientId = toBigIntId(input.userId);

  if (recipientId === null) {
    throw notificationValidationError("notice_recipient_invalid");
  }

  const content = noticeContentOf({
    template: input.template,
    variables: input.variables,
  });

  const notification = await client.notification.create({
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
  });

  await createJobFor(client, notification, input);

  return { ...notification, recipient: { email: input.recipientEmail } };
};

const claimOutboxEventsImpl = (
  db: DatabaseClient,
  input: { limit: number; now: Date }
) => {
  const leaseExpiresAt = new Date(input.now.getTime() + 5 * 60_000);

  return Effect.tryPromise({
    catch: (cause) => asNotificationError(cause, "read_notice_queue"),
    try: async () => {
      const jobs = await db.job.findMany({
        orderBy: { createdAt: "asc" },
        select: { ...jobSelect, subjectId: true },
        take: input.limit,
        where: {
          OR: [{ nextAttemptAt: null }, { nextAttemptAt: { lte: input.now } }],
          jobType: "email_notification",
          status: { in: ["pending", "retry"] },
          subjectType: "notification",
        },
      });

      if (jobs.length === 0) {
        return [] satisfies NoticeOutboxEvent[];
      }

      await db.job.updateMany({
        data: { leaseExpiresAt, status: "processing" },
        where: { id: { in: jobs.map((job) => job.id) } },
      });

      const notifications = await db.notification.findMany({
        select: notificationSelect,
        where: { id: { in: jobs.map((job) => job.subjectId) } },
      });

      const byId = new Map(notifications.map((row) => [String(row.id), row]));

      return jobs
        .map((job: JobRecordWithSubject) =>
          outboxEventOf(job, byId.get(String(job.subjectId)))
        )
        .filter((event) => event !== null);
    },
  });
};

const completeOutboxEventImpl = (db: DatabaseClient, id: string) =>
  Effect.tryPromise({
    catch: (cause) => asNotificationError(cause, "close_notice_event"),
    try: async () => {
      const jobId = toBigIntId(id);

      if (jobId === null) {
        return;
      }

      await db.job.updateMany({
        data: { leaseExpiresAt: null, status: "pending" },
        where: { id: jobId, jobType: "email_notification" },
      });
    },
  }).pipe(Effect.asVoid);

const createNotificationImpl = (
  db: DatabaseClient,
  input: PendingNotification
) =>
  Effect.tryPromise({
    catch: (cause) => asNotificationError(cause, "create_notice"),
    try: async () => {
      const recipientId = toBigIntId(input.userId);

      if (recipientId === null) {
        throw notificationValidationError("notice_recipient_invalid");
      }

      const content = noticeContentOf({
        template: input.template,
        variables: input.variables,
      });

      const existing = await db.notification.findFirst({
        orderBy: { createdAt: "desc" },
        select: notificationSelect,
        where: {
          body: content.body,
          recipientId,
          subjectSlug: input.relatedId,
          subjectType: input.relatedType,
          title: content.title,
        },
      });

      if (existing !== null) {
        const jobs = await jobsByNotification(db, [existing.id]);

        return notificationRowOf(
          existing,
          jobs.get(String(existing.id)) ?? null
        );
      }

      const notification = await createNotificationRow(db, input);

      return notificationRowOf(notification, null);
    },
  });

const enqueueNoticeImpl = (
  db: DatabaseClient,
  input: {
    availableAt: Date;
    payload: NoticeOutboxPayload;
  }
) =>
  Effect.tryPromise({
    catch: (cause) => asNotificationError(cause, "queue_notice"),
    try: async () =>
      await appendNoticeOutbox(db, {
        availableAt: input.availableAt,
        payload: input.payload,
      }),
  });

const createDeliveryJob = async (
  client: TxClient,
  notification: NotificationRecord,
  input: { error?: string | null; now: Date },
  failed: boolean
) =>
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
  });

const updateDeliveryJob = async (
  client: TxClient,
  job: JobRecord,
  input: { error?: string | null; now: Date },
  failed: boolean
) =>
  await client.job.update({
    data: {
      attempts: { increment: 1 },
      completedAt: failed ? null : input.now,
      lastError: failed ? (input.error ?? "unknown") : null,
      leaseExpiresAt: null,
      status: failed ? "failed" : "completed",
    },
    where: { id: job.id },
  });

const recordDeliveryImpl = (
  db: DatabaseClient,
  input: {
    error?: string | null;
    id: string;
    now: Date;
    status: "failed" | "sent";
  }
) =>
  Effect.tryPromise({
    catch: (cause) => asNotificationError(cause, "record_notice_delivery"),
    try: async () => {
      const current = await findNotification(db, input.id);

      if (current === null) {
        throw notificationNotFoundError("notice");
      }

      const job = await latestJobFor(db, current.id);
      const failed = input.status === "failed";

      await (job === null
        ? createDeliveryJob(db, current, input, failed)
        : updateDeliveryJob(db, job, input, failed));

      return await requireRow(db, current.slug);
    },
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
  Effect.tryPromise({
    catch: (cause) => asNotificationError(cause, "resend_notice"),
    try: async () => {
      const current = await findNotification(db, input.id);

      if (current === null) {
        throw notificationNotFoundError("notice");
      }

      const jobs = await jobsByNotification(db, [current.id]);
      const job = jobs.get(String(current.id)) ?? null;

      const status =
        job === null ? "queued" : notificationStatusForJob(job.status);

      if (!canRetryNotice(status)) {
        throw notificationConflictError("notice_not_failed");
      }

      const template = templateOfJob(job, current.notificationType);

      const copied = await db.notification.create({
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
      });

      await createJobFor(db, copied, {
        template,
        variables: variablesOfJobPayload(job?.payload),
      });
      await appendAuditRow(db, {
        action: "notice.resend",
        actorId: input.actorId,
        actorRole: input.actorRole,
        metadata: { noticeId: copied.slug, previousNoticeId: current.slug },
        outcome: "done",
        targetId: String(current.recipientId),
        targetType: "user",
      });
      const refreshed = await jobsByNotification(db, [copied.id]);

      return notificationRowOf(
        copied,
        refreshed.get(String(copied.id)) ?? null
      );
    },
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
    recordDelivery: (input) =>
      withActiveDatabase((db) => recordDeliveryImpl(db, input)),
    retryNotification: (input) =>
      withActiveDatabase((db) => retryNotificationImpl(db, input)),
  }) satisfies NoticeOutboxRepositoryContract;
