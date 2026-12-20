import type { Prisma } from "@catalyst-v2/db/generated";
import type { NoticeOutboxEvent } from "@core/modules/notifications/application/ports/notice-outbox-repository";
import type { NoticeDeliveryJob } from "@core/modules/notifications/application/ports/notice-relay-repository";
import type { NotificationRow } from "@core/modules/notifications/domain/notification";
import { notificationStatusForJob } from "@core/modules/notifications/domain/notification";
import { decodeRow } from "@core/shared/persistence-row";

import {
  jobPayloadSchema,
  jobRowRecordSchema,
  jobRowWithSubjectSchema,
  notificationRowRecordSchema,
} from "./notification-row-schemas";

export interface NotificationRowRecord {
  body: string | null;
  createdAt: Date;
  id: bigint;
  isRead: boolean;
  notificationType: string;
  readAt: Date | null;
  recipient: { email: string };
  recipientId: bigint;
  slug: string;
  subjectSlug: string | null;
  subjectType: string | null;
  title: string;
}

export interface JobRowRecord {
  attempts: number;
  completedAt: Date | null;
  id: bigint;
  idempotencyKey: string | null;
  lastError: string | null;
  leaseExpiresAt: Date | null;
  payload: Prisma.JsonValue;
  status: string;
}

export interface JobRowWithSubject extends JobRowRecord {
  subjectId: bigint;
}

type JsonInput = Prisma.JsonValue | undefined;

export const variablesOfJobPayload = (payload: JsonInput) => {
  const decoded = decodeRow(jobPayloadSchema, payload);

  return { ...decoded.variables };
};

export const templateOfJob = (
  jobInput: JobRowRecord | null,
  fallback: string
) => {
  if (jobInput === null) {
    return fallback;
  }

  const job = decodeRow(jobRowRecordSchema, jobInput);
  const { template } = job.payload;

  return template.length > 0 ? template : fallback;
};

export const notificationRowOf = (
  rowInput: NotificationRowRecord,
  jobInput: JobRowRecord | null
) => {
  const row = decodeRow(notificationRowRecordSchema, rowInput);

  const job =
    jobInput === null ? null : decodeRow(jobRowRecordSchema, jobInput);

  const status = job === null ? "queued" : notificationStatusForJob(job.status);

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
    template: templateOfJob(job, row.notificationType),
    userId: String(row.recipientId),
  } satisfies NotificationRow;
};

export const notificationRowsOf = (
  records: readonly NotificationRowRecord[],
  jobs: ReadonlyMap<string, JobRowRecord>
) =>
  records.map((record) =>
    notificationRowOf(record, jobs.get(String(record.id)) ?? null)
  );

export const outboxEventOf = (
  jobInput: JobRowWithSubject,
  notificationInput: NotificationRowRecord | undefined
) => {
  if (notificationInput === undefined) {
    return null;
  }

  const job = decodeRow(jobRowWithSubjectSchema, jobInput);

  const notification = decodeRow(
    notificationRowRecordSchema,
    notificationInput
  );

  const recipientEmail = job.payload.recipientEmail ?? "";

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
      template: templateOfJob(job, notification.notificationType),
      variables: variablesOfJobPayload(job.payload),
    },
  } satisfies NoticeOutboxEvent;
};

export const deliveryJobOf = (
  jobInput: JobRowWithSubject,
  notificationInput: NotificationRowRecord | undefined
) => {
  if (notificationInput === undefined) {
    return null;
  }

  const job = decodeRow(jobRowWithSubjectSchema, jobInput);

  const notification = decodeRow(
    notificationRowRecordSchema,
    notificationInput
  );

  if (job.leaseExpiresAt === null) {
    return null;
  }

  const recipientEmail = job.payload.recipientEmail ?? "";

  return {
    attempts: job.attempts,
    body: notification.body ?? "",
    id: String(job.id),
    idempotencyKey:
      job.idempotencyKey ??
      `notification:${notification.slug}:delivery:${String(job.id)}`,
    leaseExpiresAt: job.leaseExpiresAt,
    recipientEmail:
      recipientEmail.length > 0 ? recipientEmail : notification.recipient.email,
    subject: notification.title,
  } satisfies NoticeDeliveryJob;
};
