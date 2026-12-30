import type { DatabaseClient } from "@catalyst-v2/db";
import type { ResultType } from "@prisma/orm-postgres/components/runtime";
import { and, or } from "@prisma/orm-postgres/orm-client";
import { toBigIntId } from "@core/shared/keys";

export const notificationQuery = (client: DatabaseClient) =>
  client.orm.public.Notification
    .select(
      "body",
      "createdAt",
      "id",
      "isRead",
      "notificationType",
      "readAt",
      "recipientId",
      "slug",
      "subjectSlug",
      "subjectType",
      "title"
    )
    .include("recipient", (recipient) => recipient.select("email"));

type NotificationQueryRow = ResultType<ReturnType<typeof notificationQuery>>;

export interface NotificationRecord {
  body: string | null;
  createdAt: Date;
  id: bigint;
  isRead: boolean;
  notificationType: NotificationQueryRow["notificationType"];
  readAt: Date | null;
  recipient: { email: string };
  recipientId: bigint;
  slug: string;
  subjectSlug: string | null;
  subjectType: string | null;
  title: string;
}

export const toNotificationRecord = (
  row: NotificationQueryRow
): NotificationRecord => ({
  ...row,
  recipient: row.recipient ?? { email: "" },
});

export type JsonInput =
  | string
  | number
  | boolean
  | null
  | JsonInput[]
  | { [key: string]: JsonInput };

export const toJsonInput = (value: unknown): JsonInput => {
  if (
    value === null ||
    typeof value === "string" ||
    typeof value === "number" ||
    typeof value === "boolean"
  ) {
    return value;
  }

  if (Array.isArray(value)) {
    return value.map(toJsonInput);
  }

  if (typeof value === "object") {
    return Object.fromEntries(
      Object.entries(value).map(([key, entry]) => [key, toJsonInput(entry)])
    );
  }

  return null;
};

export const jobQuery = (client: DatabaseClient) =>
  client.orm.public.Job.select(
    "attempts",
    "completedAt",
    "id",
    "idempotencyKey",
    "lastError",
    "leaseExpiresAt",
    "payload",
    "status"
  );

type JobQueryRow = ResultType<ReturnType<typeof jobQuery>>;

export interface JobRecord {
  attempts: number;
  completedAt: Date | null;
  id: bigint;
  idempotencyKey: string | null;
  lastError: string | null;
  leaseExpiresAt: Date | null;
  payload: JsonInput;
  status: JobQueryRow["status"];
}

export const toJobRecord = (row: JobQueryRow): JobRecord => ({
  ...row,
  payload: toJsonInput(row.payload),
});

export type JobRecordWithSubject = JobRecord & { subjectId: bigint };

export const jobsByNotification = async (
  client: DatabaseClient,
  notificationIds: readonly bigint[]
) => {
  if (notificationIds.length === 0) {
    return new Map<string, JobRecordWithSubject>();
  }

  const jobs = await client.orm.public.Job.select(
    "attempts",
    "completedAt",
    "id",
    "idempotencyKey",
    "lastError",
    "leaseExpiresAt",
    "payload",
    "status",
    "subjectId"
  )
    .orderBy([(job) => job.createdAt.desc(), (job) => job.id.desc()])
    .limit(200)
    .where((job) =>
      and(
        job.jobType.eq("email_notification"),
        job.subjectId.in([...notificationIds]),
        job.subjectType.eq("notification")
      )
    )
    .all();

  const byNotification = new Map<string, JobRecordWithSubject>();

  for (const job of jobs) {
    const key = String(job.subjectId);

    if (!byNotification.has(key)) {
      byNotification.set(key, { ...toJobRecord(job), subjectId: job.subjectId });
    }
  }

  return byNotification;
};

export const findNotification = async (
  client: DatabaseClient,
  id: string
): Promise<NotificationRecord | null> => {
  const numericId = toBigIntId(id);

  const query = notificationQuery(client);

  const row =
    numericId === null
      ? await query.where({ slug: id }).first()
      : await query
          .where((notification) =>
            or(notification.slug.eq(id), notification.id.eq(numericId))
          )
          .first();

  return row === null ? null : toNotificationRecord(row);
};
