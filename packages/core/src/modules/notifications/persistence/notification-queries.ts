import type { DatabaseClient, ResultType } from "@catalyst-v2/db";
import { and, or } from "@catalyst-v2/db";
import type { NotificationStatus } from "@core/modules/notifications/domain/notification";
import { toBigIntId } from "@core/shared/keys";
import { Schema } from "effect";

export const notificationQuery = (client: DatabaseClient) =>
  client.orm.public.Notification.select(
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
  ).include("recipient", (recipient) => recipient.select("email"));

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

export const toNotificationRecord = (row: NotificationQueryRow) => ({
  ...row,
  recipient: row.recipient ?? { email: "" },
});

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
  payload: Schema.Json;
  status: JobQueryRow["status"];
}

export const toJobRecord = (row: JobQueryRow) => ({
  ...row,
  payload: Schema.is(Schema.Json)(row.payload) ? row.payload : null,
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
      byNotification.set(key, {
        ...toJobRecord(job),
        subjectId: job.subjectId,
      });
    }
  }

  return byNotification;
};

export interface NotificationPageInput {
  readonly limit: number;
  readonly recipientId?: bigint | undefined;
  readonly status?: NotificationStatus | null | undefined;
  readonly unreadOnly?: boolean | undefined;
}

const notificationPageFilters = (
  client: DatabaseClient,
  input: NotificationPageInput
) => {
  const recipient =
    input.recipientId === undefined
      ? client.raw.sql`AND TRUE`.returns("pg/bool@1")
      : client.raw.sql`AND "n"."recipient_id" = ${input.recipientId}`.returns(
          "pg/bool@1"
        );

  const unread =
    input.unreadOnly === true
      ? client.raw.sql`AND "n"."is_read" = false`.returns("pg/bool@1")
      : client.raw.sql`AND TRUE`.returns("pg/bool@1");

  if (input.status === "failed") {
    return {
      recipient,
      status: client.raw
        .sql`AND "latest_job"."status" = 'failed'::"JobStatus"`.returns(
        "pg/bool@1"
      ),
      unread,
    };
  }

  if (input.status === "sent") {
    return {
      recipient,
      status: client.raw
        .sql`AND "latest_job"."status" = 'completed'::"JobStatus"`.returns(
        "pg/bool@1"
      ),
      unread,
    };
  }

  if (input.status === "queued") {
    return {
      recipient,
      status: client.raw
        .sql`AND ("latest_job"."id" IS NULL OR "latest_job"."status" IN ('pending'::"JobStatus", 'processing'::"JobStatus", 'retry'::"JobStatus"))`.returns(
        "pg/bool@1"
      ),
      unread,
    };
  }

  return {
    recipient,
    status: client.raw.sql`AND TRUE`.returns("pg/bool@1"),
    unread,
  };
};

export const failedNotificationCount = async (client: DatabaseClient) => {
  const rows = await client.query(
    client.raw.sql`
      SELECT COUNT(*)::int AS "failed"
      FROM (
        SELECT DISTINCT ON ("j"."subject_id") "j"."subject_id", "j"."status"
        FROM "public"."jobs" AS "j"
        WHERE "j"."job_type" = 'email_notification'::"JobType"
          AND "j"."subject_type" = 'notification'
        ORDER BY "j"."subject_id" ASC, "j"."created_at" DESC, "j"."id" DESC
      ) AS "latest_job"
      JOIN "public"."notifications" AS "n" ON "n"."id" = "latest_job"."subject_id"
      WHERE "latest_job"."status" = 'failed'::"JobStatus"
    `
      .returnsRow({ failed: "pg/int4@1" })
      .build()
  );

  return rows[0]?.failed ?? 0;
};

export const notificationPage = async (
  client: DatabaseClient,
  input: NotificationPageInput
) => {
  const filters = notificationPageFilters(client, input);

  const rowSpec = {
    body: client.sql.public.notifications.columns.body,
    createdAt: client.sql.public.notifications.columns.created_at,
    id: client.sql.public.notifications.columns.id,
    isRead: client.sql.public.notifications.columns.is_read,
    jobAttempts: client.sql.public.jobs.columns.attempts,
    jobCompletedAt: client.sql.public.jobs.columns.completed_at,
    jobId: {
      ...client.sql.public.jobs.columns.id,
      nullable: true,
    },
    jobIdempotencyKey: client.sql.public.jobs.columns.idempotency_key,
    jobLastError: client.sql.public.jobs.columns.last_error,
    jobLeaseExpiresAt: client.sql.public.jobs.columns.lease_expires_at,
    jobPayload: client.sql.public.jobs.columns.payload,
    jobStatus: client.sql.public.jobs.columns.status,
    notificationType: client.sql.public.notifications.columns.notification_type,
    readAt: client.sql.public.notifications.columns.read_at,
    recipientEmail: client.sql.public.users.columns.email,
    recipientId: client.sql.public.notifications.columns.recipient_id,
    slug: client.sql.public.notifications.columns.slug,
    subjectSlug: client.sql.public.notifications.columns.subject_slug,
    subjectType: client.sql.public.notifications.columns.subject_type,
    title: client.sql.public.notifications.columns.title,
  };

  const statusFiltered = input.status !== null && input.status !== undefined;

  const rows = statusFiltered
    ? await client.query(
        client.raw.sql`
          WITH "latest_jobs" AS (
            SELECT DISTINCT ON ("j"."subject_id")
              "j"."attempts",
              "j"."completed_at",
              "j"."id",
              "j"."idempotency_key",
              "j"."last_error",
              "j"."lease_expires_at",
              "j"."payload",
              "j"."status",
              "j"."subject_id"
            FROM "public"."jobs" AS "j"
            WHERE "j"."job_type" = 'email_notification'::"JobType"
              AND "j"."subject_type" = 'notification'
            ORDER BY "j"."subject_id" ASC, "j"."created_at" DESC, "j"."id" DESC
          )
          SELECT
            "n"."body" AS "body",
            "n"."created_at" AS "createdAt",
            "n"."id" AS "id",
            "n"."is_read" AS "isRead",
            "n"."notification_type" AS "notificationType",
            "n"."read_at" AS "readAt",
            COALESCE("u"."email", '') AS "recipientEmail",
            "n"."recipient_id" AS "recipientId",
            "n"."slug" AS "slug",
            "n"."subject_slug" AS "subjectSlug",
            "n"."subject_type" AS "subjectType",
            "n"."title" AS "title",
            COALESCE("latest_job"."attempts", 0) AS "jobAttempts",
            "latest_job"."completed_at" AS "jobCompletedAt",
            "latest_job"."id" AS "jobId",
            "latest_job"."idempotency_key" AS "jobIdempotencyKey",
            "latest_job"."last_error" AS "jobLastError",
            "latest_job"."lease_expires_at" AS "jobLeaseExpiresAt",
            "latest_job"."payload" AS "jobPayload",
            COALESCE("latest_job"."status", 'pending'::"JobStatus") AS "jobStatus"
          FROM "public"."notifications" AS "n"
          LEFT JOIN "public"."users" AS "u" ON "u"."id" = "n"."recipient_id"
          LEFT JOIN "latest_jobs" AS "latest_job"
            ON "latest_job"."subject_id" = "n"."id"
          WHERE TRUE
            ${filters.recipient}
            ${filters.unread}
            ${filters.status}
          ORDER BY "n"."created_at" DESC, "n"."id" DESC
          LIMIT ${input.limit}
        `
          .returnsRow(rowSpec)
          .build()
      )
    : await client.query(
        client.raw.sql`
          SELECT
            "n"."body" AS "body",
            "n"."created_at" AS "createdAt",
            "n"."id" AS "id",
            "n"."is_read" AS "isRead",
            "n"."notification_type" AS "notificationType",
            "n"."read_at" AS "readAt",
            COALESCE("u"."email", '') AS "recipientEmail",
            "n"."recipient_id" AS "recipientId",
            "n"."slug" AS "slug",
            "n"."subject_slug" AS "subjectSlug",
            "n"."subject_type" AS "subjectType",
            "n"."title" AS "title",
            COALESCE("latest_job"."attempts", 0) AS "jobAttempts",
            "latest_job"."completed_at" AS "jobCompletedAt",
            "latest_job"."id" AS "jobId",
            "latest_job"."idempotency_key" AS "jobIdempotencyKey",
            "latest_job"."last_error" AS "jobLastError",
            "latest_job"."lease_expires_at" AS "jobLeaseExpiresAt",
            "latest_job"."payload" AS "jobPayload",
            COALESCE("latest_job"."status", 'pending'::"JobStatus") AS "jobStatus"
          FROM (
            SELECT "n".*
            FROM "public"."notifications" AS "n"
            WHERE TRUE
              ${filters.recipient}
              ${filters.unread}
            ORDER BY "n"."created_at" DESC, "n"."id" DESC
            LIMIT ${input.limit}
          ) AS "n"
          LEFT JOIN "public"."users" AS "u" ON "u"."id" = "n"."recipient_id"
          LEFT JOIN LATERAL (
            SELECT
              "j"."attempts",
              "j"."completed_at",
              "j"."id",
              "j"."idempotency_key",
              "j"."last_error",
              "j"."lease_expires_at",
              "j"."payload",
              "j"."status"
            FROM "public"."jobs" AS "j"
            WHERE "j"."job_type" = 'email_notification'::"JobType"
              AND "j"."subject_type" = 'notification'
              AND "j"."subject_id" = "n"."id"
            ORDER BY "j"."created_at" DESC, "j"."id" DESC
            LIMIT 1
          ) AS "latest_job" ON TRUE
          ORDER BY "n"."created_at" DESC, "n"."id" DESC
        `
          .returnsRow(rowSpec)
          .build()
      );

  const records: NotificationRecord[] = [];
  const jobs = new Map<string, JobRecord>();

  for (const row of rows) {
    records.push({
      body: row.body,
      createdAt: row.createdAt,
      id: row.id,
      isRead: row.isRead,
      notificationType: row.notificationType,
      readAt: row.readAt,
      recipient: { email: row.recipientEmail },
      recipientId: row.recipientId,
      slug: row.slug,
      subjectSlug: row.subjectSlug,
      subjectType: row.subjectType,
      title: row.title,
    });

    if (row.jobId !== null) {
      jobs.set(
        String(row.id),
        toJobRecord({
          attempts: row.jobAttempts,
          completedAt: row.jobCompletedAt,
          id: row.jobId,
          idempotencyKey: row.jobIdempotencyKey,
          lastError: row.jobLastError,
          leaseExpiresAt: row.jobLeaseExpiresAt,
          payload: row.jobPayload,
          status: row.jobStatus,
        })
      );
    }
  }

  return { jobs, records };
};

export const findNotification = async (client: DatabaseClient, id: string) => {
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
