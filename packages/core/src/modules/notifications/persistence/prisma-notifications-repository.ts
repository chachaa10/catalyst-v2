import { randomUUID } from "node:crypto";

import type { Database } from "@catalyst-v2/db";
import type { NotificationType, Prisma } from "@catalyst-v2/db/generated";
import { appendAuditRow } from "@core/modules/audit/audit.public";
import {
  notificationConflictError,
  notificationNotFoundError,
  notificationValidationError,
} from "@core/modules/notifications/application/notification-errors";
import type {
  NoticeOutboxEvent,
  NotificationsRepository as NotificationsRepositoryService,
  PendingNotification,
} from "@core/modules/notifications/application/ports/notifications-repository";
import type {
  NotificationRow,
  NotificationStatus,
  NoticeOutboxPayload,
} from "@core/modules/notifications/domain/notification";
import {
  renderNoticeBody,
  renderNoticeSubject,
} from "@core/modules/notifications/domain/notification";
import { toBigIntId } from "@core/shared/keys";
import { withActiveDatabase } from "@core/shared/transaction";
import type { DatabaseClient } from "@core/shared/transaction";
import { Effect, Predicate } from "effect";

import { createPrismaInboxRepository } from "./inbox-prisma-repository.js";
import { asNotificationError } from "./persistence-errors";
import { appendNoticeOutbox } from "./prisma-notice-outbox.js";
import { createPrismaStudentNoticesRepository } from "./student-notices-prisma-repository.js";

type NotificationsRepositoryContract = Parameters<
  typeof NotificationsRepositoryService.of
>[0];

type TxClient = Parameters<Parameters<Database["$transaction"]>[0]>[0];

const runWithClient = async <A>(
  client: DatabaseClient,
  run: (tx: DatabaseClient) => Promise<A>
) => await run(client);

const notificationSelect = {
  body: true,
  createdAt: true,
  id: true,
  isRead: true,
  notificationType: true,
  readAt: true,
  recipient: { select: { email: true } },
  recipientId: true,
  slug: true,
  subjectSlug: true,
  subjectType: true,
  title: true,
} as const;

type NotificationRecord = Prisma.NotificationGetPayload<{
  select: typeof notificationSelect;
}>;

interface JobRecord {
  attempts: number;
  completedAt: Date | null;
  id: bigint;
  lastError: string | null;
  payload: Prisma.JsonValue;
  status: string;
}

const jobSelect = {
  attempts: true,
  completedAt: true,
  id: true,
  lastError: true,
  payload: true,
  status: true,
} as const;

const notificationTypes = {
  admin_company_submission: "company_verification",
  admin_data_request: "correction_request",
  admin_expiry_warning: "deadline",
  admin_membership_request: "employer_claim",
  student_announcement: "announcement",
  student_clearance_cleared: "document_review",
  student_clearance_returned: "document_review",
  student_narrative_accepted: "document_review",
  student_narrative_returned: "document_review",
  student_offer_expired: "offer",
  student_war_recorded: "weekly_report_review",
  student_war_returned: "weekly_report_review",
} as const satisfies Record<string, NotificationType>;

const typeForTemplate = (template: string) =>
  Object.entries(notificationTypes).find(([key]) => key === template)?.[1] ??
  "new_message";

type JsonInput = Prisma.JsonValue | undefined;

const asRecord: (value: JsonInput) => Prisma.JsonObject = (value) =>
  Predicate.isObject(value) ? value : {};

const readString = (value: JsonInput) =>
  Predicate.isString(value) ? value : "";

const variablesOf = (payload: JsonInput) => {
  const variables = asRecord(asRecord(payload)["variables"]);
  const result: Record<string, string> = {};

  for (const [key, value] of Object.entries(variables)) {
    if (Predicate.isString(value)) {
      result[key] = value;
    }
  }

  return result;
};

const templateOf = (job: JobRecord | null, fallback: string) => {
  if (job === null) {
    return fallback;
  }

  const template = readString(asRecord(job.payload)["template"]);

  return template.length > 0 ? template : fallback;
};

type StatusOfJob = (jobStatus: string) => NotificationStatus;

const statusOfJob: StatusOfJob = (jobStatus) => {
  if (jobStatus === "completed") {
    return "sent";
  }

  if (jobStatus === "failed") {
    return "failed";
  }

  return "queued";
};

const toRow = (row: NotificationRecord, job: JobRecord | null) => {
  const status = job === null ? "queued" : statusOfJob(job.status);

  return {
    attempts: job?.attempts ?? 0,
    body: row.body ?? "",
    createdAt: row.createdAt.toISOString(),
    error: status === "failed" ? (job?.lastError ?? null) : null,
    id: row.slug,
    readAt: row.readAt?.toISOString() ?? null,
    recipientEmail: row.recipient.email,
    relatedId: row.subjectSlug,
    relatedType: row.subjectType,
    sentAt:
      status === "sent" ? (job?.completedAt?.toISOString() ?? null) : null,
    status,
    subject: row.title,
    template: templateOf(job, row.notificationType),
    userId: String(row.recipientId),
  };
};

const jobsByNotification = async (
  client: Pick<Database, "job"> | TxClient,
  notificationIds: readonly bigint[]
) => {
  if (notificationIds.length === 0) {
    return new Map<string, JobRecord & { subjectId: bigint }>();
  }

  const jobs = await client.job.findMany({
    orderBy: { createdAt: "desc" },
    select: { ...jobSelect, subjectId: true },
    where: {
      jobType: "email_notification",
      subjectId: { in: [...notificationIds] },
      subjectType: "notification",
    },
  });

  const byNotification = new Map<string, JobRecord & { subjectId: bigint }>();

  for (const job of jobs) {
    const key = String(job.subjectId);

    if (!byNotification.has(key)) {
      byNotification.set(key, job);
    }
  }

  return byNotification;
};

const rowsFrom = (
  records: readonly NotificationRecord[],
  jobs: ReadonlyMap<string, JobRecord>
) =>
  records.map((record) => toRow(record, jobs.get(String(record.id)) ?? null));

const findNotification = async (
  client: Pick<Database, "notification"> | TxClient,
  id: string
) => {
  const numericId = toBigIntId(id);

  const where: Prisma.NotificationWhereInput =
    numericId === null
      ? { slug: id }
      : { OR: [{ slug: id }, { id: numericId }] };

  return await client.notification.findFirst({
    select: notificationSelect,
    where,
  });
};

const readRow = async (
  client: Pick<Database, "notification" | "job"> | TxClient,
  id: string
) => {
  const record = await findNotification(client, id);

  if (record === null) {
    return null;
  }

  const jobs = await jobsByNotification(client, [record.id]);

  return toRow(record, jobs.get(String(record.id)) ?? null);
};

const requireRow = async (
  client: Pick<Database, "notification" | "job"> | TxClient,
  id: string
) => {
  const row = await readRow(client, id);

  if (row === null) {
    throw notificationNotFoundError("notice");
  }

  return row;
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

  const notification = await client.notification.create({
    data: {
      body: renderNoticeBody(input.template, input.variables),
      notificationType: typeForTemplate(input.template),
      recipientId,
      slug: randomUUID(),
      subjectSlug: input.relatedId,
      subjectType: input.relatedType,
      title: renderNoticeSubject(input.template, input.variables),
    },
    select: notificationSelect,
  });

  await createJobFor(client, notification, input);

  return notification;
};

const payloadForJob = (
  job: JobRecord & { subjectId: bigint },
  notification: NotificationRecord | undefined
) => {
  if (notification === undefined) {
    return null;
  }

  const payload = asRecord(job.payload);
  const recipientEmail = readString(payload["recipientEmail"]);

  return {
    id: String(job.id),
    payload: {
      recipientEmail:
        recipientEmail.length > 0
          ? recipientEmail
          : notification.recipient.email,
      recipientUserId: String(notification.recipientId),
      relatedId: notification.subjectSlug,
      relatedType: notification.subjectType,
      template: templateOf(job, notification.notificationType),
      variables: variablesOf(job.payload),
    },
  };
};

const notificationWhereFor = (input: {
  unreadOnly?: boolean;
  userId?: string | null;
}) => {
  const where: Prisma.NotificationWhereInput = {};

  if (input.unreadOnly === true) {
    where.isRead = false;
  }

  if (
    input.userId !== null &&
    input.userId !== undefined &&
    input.userId !== ""
  ) {
    where.recipientId = toBigIntId(input.userId) ?? -1n;
  }

  return where;
};

const pageOf = (
  rows: readonly NotificationRow[],
  input: { limit?: number; status?: NotificationStatus | null }
) => {
  const filtered =
    input.status === null || input.status === undefined
      ? rows
      : rows.filter((row) => row.status === input.status);

  return filtered.slice(0, Math.min(Math.max(input.limit ?? 50, 1), 200));
};

const claimOutboxEventsImpl = (
  db: DatabaseClient,
  input: { limit: number; now: Date }
) =>
  Effect.tryPromise({
    catch: (cause) => asNotificationError(cause, "read_notice_queue"),
    try: async () =>
      await runWithClient(db, async (tx) => {
        const jobs = await tx.job.findMany({
          orderBy: { createdAt: "asc" },
          select: { ...jobSelect, subjectId: true },
          take: input.limit,
          where: {
            OR: [
              { nextAttemptAt: null },
              { nextAttemptAt: { lte: input.now } },
            ],
            jobType: "email_notification",
            status: { in: ["pending", "retry"] },
            subjectType: "notification",
          },
        });

        if (jobs.length === 0) {
          return [] satisfies NoticeOutboxEvent[];
        }

        const leaseExpiresAt = new Date(input.now.getTime() + 5 * 60_000);
        await tx.job.updateMany({
          data: { leaseExpiresAt, status: "processing" },
          where: { id: { in: jobs.map((job) => job.id) } },
        });

        const notifications = await tx.notification.findMany({
          select: notificationSelect,
          where: { id: { in: jobs.map((job) => job.subjectId) } },
        });

        const byId = new Map(notifications.map((row) => [String(row.id), row]));

        return jobs
          .map((job) => payloadForJob(job, byId.get(String(job.subjectId))))
          .filter((event) => event !== null);
      }),
  });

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
    try: async () =>
      await runWithClient(db, async (tx) => {
        const recipientId = toBigIntId(input.userId);

        if (recipientId === null) {
          throw notificationValidationError("notice_recipient_invalid");
        }

        const existing = await tx.notification.findFirst({
          orderBy: { createdAt: "desc" },
          select: notificationSelect,
          where: {
            body: renderNoticeBody(input.template, input.variables),
            recipientId,
            subjectSlug: input.relatedId,
            subjectType: input.relatedType,
            title: renderNoticeSubject(input.template, input.variables),
          },
        });

        if (existing !== null) {
          const jobs = await jobsByNotification(tx, [existing.id]);

          return toRow(existing, jobs.get(String(existing.id)) ?? null);
        }

        const notification = await createNotificationRow(tx, input);

        return toRow(notification, null);
      }),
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

const failedCountImpl = (db: DatabaseClient) =>
  Effect.tryPromise({
    catch: (cause) => asNotificationError(cause, "count_failed_notices"),
    try: async () => {
      const records = await db.notification.findMany({
        select: notificationSelect,
        take: 1000,
      });

      const jobs = await jobsByNotification(
        db,
        records.map((record) => record.id)
      );

      return rowsFrom(records, jobs).filter((row) => row.status === "failed")
        .length;
    },
  });

const listNotificationsImpl = (
  db: DatabaseClient,
  input: {
    limit?: number;
    status?: NotificationRow["status"] | null;
    unreadOnly?: boolean;
    userId?: string | null;
  }
) =>
  Effect.tryPromise({
    catch: (cause) => asNotificationError(cause, "read_notices"),
    try: async () => {
      const records = await db.notification.findMany({
        orderBy: { createdAt: "desc" },
        select: notificationSelect,
        take: 1000,
        where: notificationWhereFor(input),
      });

      const jobs = await jobsByNotification(
        db,
        records.map((record) => record.id)
      );

      return pageOf(rowsFrom(records, jobs), input);
    },
  });

const markAllReadImpl = (
  db: DatabaseClient,
  input: { userId: string; now: Date }
) =>
  Effect.tryPromise({
    catch: (cause) => asNotificationError(cause, "mark_notices_read"),
    try: async () => {
      const recipientId = toBigIntId(input.userId);

      if (recipientId === null) {
        return 0;
      }

      const result = await db.notification.updateMany({
        data: { isRead: true, readAt: input.now },
        where: { isRead: false, recipientId },
      });

      return result.count;
    },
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
    try: async () =>
      await runWithClient(db, async (tx) => {
        const current = await findNotification(tx, input.id);

        if (current === null) {
          throw notificationNotFoundError("notice");
        }

        const job = await latestJobFor(tx, current.id);
        const failed = input.status === "failed";

        await (job === null
          ? createDeliveryJob(tx, current, input, failed)
          : updateDeliveryJob(tx, job, input, failed));

        return await requireRow(tx, current.slug);
      }),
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
    try: async () =>
      await runWithClient(db, async (tx) => {
        const current = await findNotification(tx, input.id);

        if (current === null) {
          throw notificationNotFoundError("notice");
        }

        const jobs = await jobsByNotification(tx, [current.id]);
        const job = jobs.get(String(current.id)) ?? null;
        const status = job === null ? "queued" : statusOfJob(job.status);

        if (status !== "failed") {
          throw notificationConflictError("notice_not_failed");
        }

        const template = templateOf(job, current.notificationType);

        const copied = await tx.notification.create({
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

        await createJobFor(tx, copied, {
          template,
          variables: variablesOf(job?.payload),
        });
        await appendAuditRow(tx, {
          action: "notice.resend",
          actorId: input.actorId,
          actorRole: input.actorRole,
          metadata: { noticeId: copied.slug, previousNoticeId: current.slug },
          outcome: "done",
          targetId: String(current.recipientId),
          targetType: "user",
        });
        const refreshed = await jobsByNotification(tx, [copied.id]);

        return toRow(copied, refreshed.get(String(copied.id)) ?? null);
      }),
  });

const unreadCountImpl = (db: DatabaseClient, input: { userId: string }) =>
  Effect.tryPromise({
    catch: (cause) => asNotificationError(cause, "count_unread_notices"),
    try: async () => {
      const recipientId = toBigIntId(input.userId);

      if (recipientId === null) {
        return 0;
      }

      return await db.notification.count({
        where: { isRead: false, recipientId },
      });
    },
  });

export const createPrismaNotificationsRepository = () => {
  const repository: NotificationsRepositoryContract = {
    claimOutboxEvents: (input) =>
      withActiveDatabase((db) => claimOutboxEventsImpl(db, input)),
    completeOutboxEvent: (id) =>
      withActiveDatabase((db) => completeOutboxEventImpl(db, id)),
    createNotification: (input) =>
      withActiveDatabase((db) => createNotificationImpl(db, input)),
    enqueueNotice: (input) =>
      withActiveDatabase((db) => enqueueNoticeImpl(db, input)),
    failedCount: withActiveDatabase((db) => failedCountImpl(db)),
    listNotifications: (input) =>
      withActiveDatabase((db) => listNotificationsImpl(db, input)),
    markAllRead: (input) =>
      withActiveDatabase((db) => markAllReadImpl(db, input)),
    recordDelivery: (input) =>
      withActiveDatabase((db) => recordDeliveryImpl(db, input)),
    retryNotification: (input) =>
      withActiveDatabase((db) => retryNotificationImpl(db, input)),
    unreadCount: (input) =>
      withActiveDatabase((db) => unreadCountImpl(db, input)),
    ...createPrismaInboxRepository(),
    ...createPrismaStudentNoticesRepository(),
  };

  return repository;
};
