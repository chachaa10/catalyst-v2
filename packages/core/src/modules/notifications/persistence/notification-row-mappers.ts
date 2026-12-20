import type { Prisma } from "@catalyst-v2/db/generated";
import type { NoticeOutboxEvent } from "@core/modules/notifications/application/ports/notice-outbox-repository";
import type { NoticeDeliveryJob } from "@core/modules/notifications/application/ports/notice-relay-repository";
import type { NotificationRow } from "@core/modules/notifications/domain/notification";
import { notificationStatusForJob } from "@core/modules/notifications/domain/notification";
import { Predicate } from "effect";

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

const asRecord: (value: JsonInput) => Prisma.JsonObject = (value) =>
  Predicate.isObject(value) ? value : {};

const readString = (value: JsonInput) =>
  Predicate.isString(value) ? value : "";

export const variablesOfJobPayload = (payload: JsonInput) => {
  const variables = asRecord(asRecord(payload)["variables"]);
  const result: Record<string, string> = {};

  for (const [key, value] of Object.entries(variables)) {
    if (Predicate.isString(value)) {
      result[key] = value;
    }
  }

  return result;
};

export const templateOfJob = (job: JobRowRecord | null, fallback: string) => {
  if (job === null) {
    return fallback;
  }

  const template = readString(asRecord(job.payload)["template"]);

  return template.length > 0 ? template : fallback;
};

export const notificationRowOf = (
  row: NotificationRowRecord,
  job: JobRowRecord | null
) => {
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
  job: JobRowWithSubject,
  notification: NotificationRowRecord | undefined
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
      template: templateOfJob(job, notification.notificationType),
      variables: variablesOfJobPayload(job.payload),
    },
  } satisfies NoticeOutboxEvent;
};

export const deliveryJobOf = (
  job: JobRowWithSubject,
  notification: NotificationRowRecord | undefined
) => {
  if (notification === undefined || job.leaseExpiresAt === null) {
    return null;
  }

  const payload = asRecord(job.payload);
  const recipientEmail = readString(payload["recipientEmail"]);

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
