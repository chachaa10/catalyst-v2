import type { NoticeOutboxEvent } from "@core/modules/notifications/application/ports/notice-outbox-repository";
import type { NoticeDeliveryJob } from "@core/modules/notifications/application/ports/notice-relay-repository";
import type { NotificationRow } from "@core/modules/notifications/domain/notification";
import { notificationStatusForJob } from "@core/modules/notifications/domain/notification";
import { decodeRowResult } from "@core/shared/persistence-row";
import type { Schema } from "effect";
import { Result } from "effect";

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

export interface JobPayloadInput {
  readonly recipientEmail?: string | undefined;
  readonly template: string;
  readonly variables?: { readonly [key: string]: string } | undefined;
}

export interface JobRowRecord {
  attempts: number;
  completedAt: Date | null;
  id: bigint;
  idempotencyKey: string | null;
  lastError: string | null;
  leaseExpiresAt: Date | null;
  payload: JobPayloadInput | Schema.Json;
  status: string;
}

export interface JobRowWithSubject extends JobRowRecord {
  subjectId: bigint;
}

type JsonInput = JobPayloadInput | Schema.Json | undefined;

export const variablesOfJobPayload = (payload: JsonInput) =>
  Result.map(decodeRowResult(jobPayloadSchema, payload), (decoded) => ({
    ...decoded.variables,
  }));

export const templateOfJob = (
  jobInput: JobRowRecord | null,
  fallback: string
) => {
  if (jobInput === null) {
    return Result.succeed(fallback);
  }

  return Result.map(decodeRowResult(jobRowRecordSchema, jobInput), (job) => {
    const { template } = job.payload;

    return template.length > 0 ? template : fallback;
  });
};

export const notificationRowOf = (
  rowInput: NotificationRowRecord,
  jobInput: JobRowRecord | null
) =>
  Result.flatMap(
    Result.all({
      job:
        jobInput === null
          ? Result.succeed(null)
          : decodeRowResult(jobRowRecordSchema, jobInput),
      row: decodeRowResult(notificationRowRecordSchema, rowInput),
    }),
    ({ job, row }) => {
      const status =
        job === null ? "queued" : notificationStatusForJob(job.status);

      return Result.map(
        templateOfJob(job, row.notificationType),
        (template) =>
          ({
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
              status === "sent"
                ? (job?.completedAt?.toISOString() ?? null)
                : null,
            status,
            subject: row.title,
            template,
            userId: String(row.recipientId),
          }) satisfies NotificationRow
      );
    }
  );

export const notificationRowsOf = (
  records: readonly NotificationRowRecord[],
  jobs: ReadonlyMap<string, JobRowRecord>
) =>
  Result.all(
    records.map((record) =>
      notificationRowOf(record, jobs.get(String(record.id)) ?? null)
    )
  );

export const outboxEventOf = (
  jobInput: JobRowWithSubject,
  notificationInput: NotificationRowRecord | undefined
) => {
  if (notificationInput === undefined) {
    return Result.succeed(null);
  }

  return Result.flatMap(
    Result.all({
      job: decodeRowResult(jobRowWithSubjectSchema, jobInput),
      notification: decodeRowResult(
        notificationRowRecordSchema,
        notificationInput
      ),
    }),
    ({ job, notification }) => {
      const recipientEmail = job.payload.recipientEmail ?? "";

      return Result.map(
        Result.all({
          template: templateOfJob(job, notification.notificationType),
          variables: variablesOfJobPayload(job.payload),
        }),
        ({ template, variables }) =>
          ({
            id: String(job.id),
            payload: {
              recipientEmail:
                recipientEmail.length > 0
                  ? recipientEmail
                  : notification.recipient.email,
              recipientUserId: String(notification.recipientId),
              relatedId: notification.subjectSlug,
              relatedType: notification.subjectType,
              template,
              variables,
            },
          }) satisfies NoticeOutboxEvent
      );
    }
  );
};

export const deliveryJobOf = (
  jobInput: JobRowWithSubject,
  notificationInput: NotificationRowRecord | undefined
) => {
  if (notificationInput === undefined) {
    return Result.succeed(null);
  }

  return Result.flatMap(
    Result.all({
      job: decodeRowResult(jobRowWithSubjectSchema, jobInput),
      notification: decodeRowResult(
        notificationRowRecordSchema,
        notificationInput
      ),
    }),
    ({ job, notification }) => {
      if (job.leaseExpiresAt === null) {
        return Result.succeed(null);
      }

      const recipientEmail = job.payload.recipientEmail ?? "";

      return Result.succeed({
        attempts: job.attempts,
        body: notification.body ?? "",
        id: String(job.id),
        idempotencyKey:
          job.idempotencyKey ??
          `notification:${notification.slug}:delivery:${String(job.id)}`,
        leaseExpiresAt: job.leaseExpiresAt,
        notificationId: String(notification.id),
        recipientEmail:
          recipientEmail.length > 0
            ? recipientEmail
            : notification.recipient.email,
        recipientUserId: String(notification.recipientId),
        relatedId: notification.subjectSlug,
        relatedType: notification.subjectType,
        subject: notification.title,
        template: job.payload.template,
      } satisfies NoticeDeliveryJob);
    }
  );
};
