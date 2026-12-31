import type { DatabaseClient } from "@catalyst-v2/db";
import { and, or } from "@catalyst-v2/db";
import type {
  EmailQueueClaimInput,
  EmailQueueJobRecord,
  EmailQueueOutcomeInput,
  EmailQueueReleaseInput,
  EmailQueueRepositoryContract,
} from "@core/modules/notifications/application/ports/email-queue-repository";
import { noticeContentOf } from "@core/modules/notifications/domain/notification";
import {
  authenticationEmailSubjectTypes,
  dailyBulkLimitFromSetting,
  normalizedEmailDailyBulkLimit,
  philippineDayStart,
  routineNoticeTemplates,
} from "@core/shared/email-queue";
import { toBigIntId } from "@core/shared/keys";
import { liftRowResult } from "@core/shared/persistence-row";
import type { RowDecodeError } from "@core/shared/persistence-row";
import { withActiveDatabase } from "@core/shared/transaction";
import type { Result } from "effect";
import { Effect, Schema, Option } from "effect";

import { applicationConversationAccessForActor } from "./inbox-prisma-repository";
import { asNotificationError } from "./persistence-errors";

type NotificationDatabaseReason = Parameters<typeof asNotificationError>[1];

const maxAttemptsError = "max attempts exceeded";

const dbCall = <A>(reason: NotificationDatabaseReason, run: () => Promise<A>) =>
  Effect.tryPromise({
    catch: (cause) => asNotificationError(cause, reason),
    try: run,
  });

const decode = <A>(
  reason: NotificationDatabaseReason,
  result: Result.Result<A, RowDecodeError>
) => liftRowResult(result, (cause) => asNotificationError(cause, reason));

const jobStatusSchema = Schema.Literals([
  "pending",
  "processing",
  "retry",
  "completed",
  "failed",
]);

const queueRowSchema = Schema.Struct({
  attempts: Schema.Finite,
  completedAt: Schema.NullOr(Schema.Date),
  createdAt: Schema.Date,
  id: Schema.BigInt,
  idempotencyKey: Schema.NullOr(Schema.String),
  lastError: Schema.NullOr(Schema.String),
  leaseExpiresAt: Schema.NullOr(Schema.Date),
  nextAttemptAt: Schema.NullOr(Schema.Date),
  payload: Schema.Unknown,
  status: jobStatusSchema,
  subjectId: Schema.BigInt,
  subjectSlug: Schema.NullOr(Schema.String),
  subjectType: Schema.String,
});

const prioritySchema = Schema.Struct({
  priority: Schema.Finite,
});

const usedSchema = Schema.Struct({
  used: Schema.Finite,
});

const inList = (db: DatabaseClient, values: readonly string[]) => {
  if (values.length === 0) {
    return db.raw.sql`NULL`.returns("pg/text@1");
  }

  const strings = ["", ...values.slice(1).map(() => ", "), ""];

  const template: TemplateStringsArray = Object.assign(strings, {
    raw: [...strings],
  });

  return db.raw.sql(template, ...values).returns("pg/text@1");
};

const prioritySql = (db: DatabaseClient) =>
  db.raw.sql`CASE
  WHEN "subject_type" IN (${inList(db, [...authenticationEmailSubjectTypes])}) THEN 0
  WHEN "payload"->>'category' IN ('authentication', 'recovery') THEN 0
  WHEN "subject_type" = 'activation' THEN 2
  WHEN "payload"->>'template' IN (${inList(db, [...routineNoticeTemplates])}) THEN 3
  ELSE 1
END`.returns("pg/int4@1");

const dueSql = (db: DatabaseClient, now: Date) =>
  db.raw.sql`(
  (
    "status" IN ('pending'::"JobStatus", 'retry'::"JobStatus")
    AND ("next_attempt_at" IS NULL OR "next_attempt_at" <= ${now.toISOString()}::timestamptz)
  )
  OR (
    "status" = 'processing'::"JobStatus"
    AND ("lease_expires_at" IS NULL OR "lease_expires_at" <= ${now.toISOString()}::timestamptz)
    AND ("next_attempt_at" IS NULL OR "next_attempt_at" <= ${now.toISOString()}::timestamptz)
  )
)`.returns("pg/bool@1");

const countUsed = async (db: DatabaseClient, day: Date) =>
  await db.query(
    db.raw.sql`
      SELECT COUNT(*)::int AS "used"
      FROM "jobs"
      WHERE "job_type" = 'email_notification'::"JobType"
        AND "subject_type" NOT IN (${inList(db, [...authenticationEmailSubjectTypes])})
        AND COALESCE("payload"->>'category', '') NOT IN ('authentication', 'recovery')
        AND (
          ("status" = 'completed'::"JobStatus" AND "completed_at" >= ${day.toISOString()}::timestamptz)
          OR "status" = 'processing'::"JobStatus"
          OR ("last_error" = 'uncertain' AND "updated_at" >= ${day.toISOString()}::timestamptz)
        )
    `
      .returnsRow({ used: "pg/int4@1" })
      .build()
  );

const reclaimStaleJobs = async (
  db: DatabaseClient,
  input: { maxAttempts: number; now: Date }
) => {
  await db.execute(
    db.raw.sql`
      UPDATE "jobs"
      SET "status" = 'failed'::"JobStatus",
          "lease_expires_at" = NULL,
          "next_attempt_at" = NULL,
          "last_error" = COALESCE("last_error", ${maxAttemptsError}),
          "updated_at" = ${input.now.toISOString()}::timestamptz
      WHERE "job_type" = 'email_notification'::"JobType"
        AND "attempts" >= ${input.maxAttempts}
        AND (
          (
            "status" = 'processing'::"JobStatus"
            AND ("lease_expires_at" IS NULL OR "lease_expires_at" <= ${input.now.toISOString()}::timestamptz)
          )
          OR (
            "status" IN ('pending'::"JobStatus", 'retry'::"JobStatus")
            AND ("next_attempt_at" IS NULL OR "next_attempt_at" <= ${input.now.toISOString()}::timestamptz)
          )
        )
    `
      .affectedCount()
      .build()
  );

  await db.orm.public.Job.where((job) =>
    and(
      job.jobType.eq("email_notification"),
      job.leaseExpiresAt.lte(input.now),
      job.status.eq("completed")
    )
  ).updateAndCount({ leaseExpiresAt: null });
};

const quotaPaused = async (db: DatabaseClient, now: Date) =>
  (await db.orm.public.Job.select("id")
    .where((job) =>
      and(
        job.jobType.eq("email_notification"),
        job.lastError.eq("quota"),
        job.nextAttemptAt.gt(now)
      )
    )
    .first()) !== null;

const minPriorityFor = async (
  db: DatabaseClient,
  input: {
    maxAttempts: number;
    now: Date;
    remaining: number;
  }
) =>
  await db.query(
    db.raw.sql`
      SELECT (${prioritySql(db)}) AS "priority"
      FROM "jobs"
      WHERE "job_type" = 'email_notification'::"JobType"
        AND "attempts" < ${input.maxAttempts}
        AND ${dueSql(db, input.now)}
        AND ((${prioritySql(db)}) = 0 OR ${input.remaining} > 0)
      ORDER BY 1 ASC
      LIMIT 1
    `
      .returnsRow({ priority: "pg/int4@1" })
      .build()
  );

const selectDueRows = async (
  db: DatabaseClient,
  input: EmailQueueClaimInput & {
    minPriority: number;
    remaining: number;
  }
) => {
  const claimLimit =
    input.minPriority === 0
      ? input.limit
      : Math.min(input.limit, input.remaining);

  if (claimLimit <= 0) {
    return [];
  }

  const { excludeSubjectTypes, subjectTypes } = input;

  if (subjectTypes !== undefined && subjectTypes.length === 0) {
    return [];
  }

  const subjectFilter =
    subjectTypes === undefined
      ? db.raw.sql`AND TRUE`.returns("pg/bool@1")
      : db.raw
          .sql`AND "subject_type" IN (${inList(db, [...subjectTypes])})`.returns(
          "pg/bool@1"
        );

  const excludeSubjectFilter =
    excludeSubjectTypes === undefined || excludeSubjectTypes.length === 0
      ? db.raw.sql`AND TRUE`.returns("pg/bool@1")
      : db.raw
          .sql`AND "subject_type" NOT IN (${inList(db, [...excludeSubjectTypes])})`.returns(
          "pg/bool@1"
        );

  const subjectIdFilter =
    input.subjectId === undefined
      ? db.raw.sql`AND TRUE`.returns("pg/bool@1")
      : db.raw.sql`AND "subject_id" = ${input.subjectId}`.returns("pg/bool@1");

  return await db.query(
    db.raw.sql`
      SELECT
        "attempts",
        "completed_at" AS "completedAt",
        "created_at" AS "createdAt",
        "id",
        "idempotency_key" AS "idempotencyKey",
        "last_error" AS "lastError",
        "lease_expires_at" AS "leaseExpiresAt",
        "next_attempt_at" AS "nextAttemptAt",
        "payload",
        "status",
        "subject_id" AS "subjectId",
        "subject_slug" AS "subjectSlug",
        "subject_type" AS "subjectType"
      FROM "jobs"
      WHERE "job_type" = 'email_notification'::"JobType"
        AND "attempts" < ${input.maxAttempts}
        AND ${dueSql(db, input.now)}
        AND ((${prioritySql(db)}) = ${input.minPriority})
        AND ((${prioritySql(db)}) = 0 OR ${input.remaining} > 0)
        ${subjectFilter}
        ${excludeSubjectFilter}
        ${subjectIdFilter}
      ORDER BY
        COALESCE("next_attempt_at", '-infinity'::timestamptz) ASC,
        "created_at" ASC,
        "id" ASC
      LIMIT ${claimLimit}
      FOR UPDATE
    `
      .returnsRow({
        attempts: db.sql.public.jobs.columns.attempts,
        completedAt: db.sql.public.jobs.columns.completed_at,
        createdAt: db.sql.public.jobs.columns.created_at,
        id: db.sql.public.jobs.columns.id,
        idempotencyKey: db.sql.public.jobs.columns.idempotency_key,
        lastError: db.sql.public.jobs.columns.last_error,
        leaseExpiresAt: db.sql.public.jobs.columns.lease_expires_at,
        nextAttemptAt: db.sql.public.jobs.columns.next_attempt_at,
        payload: db.sql.public.jobs.columns.payload,
        status: db.sql.public.jobs.columns.status,
        subjectId: db.sql.public.jobs.columns.subject_id,
        subjectSlug: db.sql.public.jobs.columns.subject_slug,
        subjectType: db.sql.public.jobs.columns.subject_type,
      })
      .build()
  );
};

const claimDueJobsImpl = (db: DatabaseClient, input: EmailQueueClaimInput) =>
  Effect.gen(function* claimDueJobsEffect() {
    const paused = yield* dbCall("read_notice_queue", async () => {
      await db.execute(
        db.raw
          .sql`SELECT pg_advisory_xact_lock(hashtext('catalyst-email-queue'))`
          .affectedCount()
          .build()
      );

      return await quotaPaused(db, input.now);
    });

    yield* dbCall("read_notice_queue", async () => {
      await reclaimStaleJobs(db, {
        maxAttempts: input.maxAttempts,
        now: input.now,
      });
    });

    const usedRows = yield* dbCall(
      "read_notice_queue",
      async () => await countUsed(db, philippineDayStart(input.now))
    );

    const used = yield* decode(
      "read_notice_queue",
      Schema.decodeResult(Schema.Array(usedSchema))(usedRows)
    );

    const remaining = paused ? 0 : input.dailyLimit - (used[0]?.used ?? 0);

    const minRows = yield* dbCall(
      "read_notice_queue",
      async () =>
        await minPriorityFor(db, {
          maxAttempts: input.maxAttempts,
          now: input.now,
          remaining,
        })
    );

    const min = yield* decode(
      "read_notice_queue",
      Schema.decodeResult(Schema.Array(prioritySchema))(minRows)
    );

    const minPriority = min[0]?.priority;

    if (minPriority === undefined) {
      return [];
    }

    const dueRows = yield* dbCall(
      "read_notice_queue",
      async () =>
        await selectDueRows(db, {
          ...input,
          minPriority,
          remaining,
        })
    );

    const selected = yield* decode(
      "read_notice_queue",
      Schema.decodeResult(Schema.Array(queueRowSchema))(dueRows)
    );

    if (selected.length === 0) {
      return [];
    }

    const ids = selected.map((row) => row.id);

    yield* dbCall("read_notice_queue", async () => {
      await db.orm.public.Job.where((job) => job.id.in(ids)).updateAndCount(
        (job, { fns }) => ({
          attempts: fns.raw`${job.attempts} + 1`.returns("pg/int4@1"),
          lastError: null,
          leaseExpiresAt: input.leaseExpiresAt,
          nextAttemptAt: null,
          status: "processing",
          updatedAt: input.now,
        })
      );
    });

    return selected.map((row) => ({
      ...row,
      attempts: row.attempts + 1,
      lastError: null,
      leaseExpiresAt: input.leaseExpiresAt,
      nextAttemptAt: null,
      status: "processing" as const,
    }));
  });

const recordOutcomeImpl = (
  db: DatabaseClient,
  input: EmailQueueOutcomeInput
) => {
  const failed = input.status !== "completed";

  return dbCall("record_notice_delivery", async () => {
    await db.orm.public.Job.where((job) =>
      and(
        job.id.eq(input.jobId),
        job.leaseExpiresAt.eq(input.leaseExpiresAt),
        job.status.in(["processing", "completed"])
      )
    ).updateAndCount({
      completedAt: input.status === "completed" ? input.now : null,
      lastError: failed ? (input.lastError ?? "unknown") : null,
      leaseExpiresAt:
        input.status === "completed" && input.releaseLease !== true
          ? input.leaseExpiresAt
          : null,
      nextAttemptAt:
        input.status === "retry" ? (input.nextAttemptAt ?? null) : null,
      status: input.status,
    });
  }).pipe(Effect.asVoid);
};

const releaseClaimedImpl = (
  db: DatabaseClient,
  input: EmailQueueReleaseInput
) =>
  Effect.gen(function* releaseClaimedEffect() {
    if (input.ids.length === 0) {
      return;
    }

    yield* dbCall("record_notice_delivery", async () => {
      await db.orm.public.Job.where((job) =>
        and(
          job.id.in([...input.ids]),
          job.leaseExpiresAt.eq(input.leaseExpiresAt),
          job.status.eq("processing")
        )
      ).updateAndCount((job, { fns }) => ({
        attempts: fns.raw`${job.attempts} - 1`.returns("pg/int4@1"),
        leaseExpiresAt: null,
        status: "pending",
        updatedAt: input.now,
      }));
    });
  });

const resolveDailyLimitImpl = (db: DatabaseClient, override?: number) => {
  if (override !== undefined) {
    return Effect.succeed(normalizedEmailDailyBulkLimit(override));
  }

  return dbCall("read_notice_queue", async () => {
    const setting = await db.orm.public.SystemSetting.select("settingValue")
      .where({ settingKey: "email.daily_limit" })
      .first();

    return dailyBulkLimitFromSetting(setting?.settingValue);
  });
};

const setDailyLimitImpl = (db: DatabaseClient, limit: number) =>
  dbCall("queue_notice", async () => {
    const normalized = normalizedEmailDailyBulkLimit(limit);

    await db.orm.public.SystemSetting.upsert({
      create: { settingKey: "email.daily_limit", settingValue: normalized },
      update: { settingValue: normalized },
      conflictOn: ["settingKey"],
    });

    return normalized;
  });

const reminderPayload = Schema.Struct({
  recipientUserId: Schema.String,
  roundSlug: Schema.String,
  scheduleVersion: Schema.Finite,
  template: Schema.Literals([
    "student_interview_reminder",
    "representative_interview_reminder",
  ]),
  variables: Schema.Record(Schema.String, Schema.String),
});

const reminderIdentity = (job: EmailQueueJobRecord) => {
  const decoded = Schema.decodeUnknownOption(reminderPayload)(job.payload);

  if (
    Option.isNone(decoded) ||
    job.subjectSlug === null ||
    job.subjectType !== "application"
  ) {
    return null;
  }

  const payload = decoded.value;
  const recipientId = toBigIntId(payload.recipientUserId);

  if (recipientId === null) {
    return null;
  }

  return { recipientId, payload, applicationSlug: job.subjectSlug };
};

const prepareReminder = async (
  db: DatabaseClient,
  job: EmailQueueJobRecord,
  now: Date
) => {
  const identity = reminderIdentity(job);

  if (identity === null) {
    return null;
  }

  const { recipientId, payload, applicationSlug } = identity;

  const round = await db.orm.public.InterviewRound.select("startsAt")
    .where((interviewRound) =>
      and(
        interviewRound.slug.eq(payload.roundSlug),
        interviewRound.scheduleVersion.eq(payload.scheduleVersion),
        interviewRound.applicationId.eq(job.subjectId),
        interviewRound.application.some((application) =>
          application.slug.eq(applicationSlug)
        ),
        interviewRound.startsAt.gt(now),
        interviewRound.cancelledAt.eq(null),
        interviewRound.attendanceOutcome.eq(null)
      )
    )
    .first();

  if (
    round === null ||
    round.startsAt.toISOString() !== payload.variables["scheduledAt"]
  ) {
    return null;
  }

  const access = await applicationConversationAccessForActor(db, {
    actorId: payload.recipientUserId,
    applicationSlug,
  });

  if (access?.authorized !== true) {
    return null;
  }

  const recipient = await db.orm.public.User.select("email")
    .where((user) =>
      and(
        user.id.eq(recipientId),
        user.role.eq(
          payload.template === "student_interview_reminder"
            ? "student"
            : "company_representative"
        ),
        user.status.eq("active"),
        user.archivedAt.eq(null),
        user.banned.neq(true)
      )
    )
    .first();

  if (recipient === null) {
    return null;
  }

  const slug = `interview-reminder-${String(job.id)}`;
  await db.orm.public.Notification.upsert({
    create: {
      ...noticeContentOf(payload),
      slug,
      recipientId,
      subjectSlug: applicationSlug,
      subjectType: "application",
    },
    update: {},
    conflictOn: ["slug"],
  });

  return recipient.email;
};

const metric = <A>(read: (db: DatabaseClient) => Promise<A>) =>
  withActiveDatabase((db) =>
    dbCall("read_notice_queue", async () => await read(db))
  );

const mailStatus = async (db: DatabaseClient, now: Date) => {
  if (await quotaPaused(db, now)) {
    return "Quota paused";
  }

  const latest = await db.orm.public.Job.select("status", "lastError")
    .where((job) =>
      and(
        job.jobType.eq("email_notification"),
        job.status.in(["completed", "failed", "retry"])
      )
    )
    .orderBy([(job) => job.updatedAt.desc(), (job) => job.id.desc()])
    .first();

  if (!latest) {
    return null;
  }

  if (latest.status === "completed") {
    return "Provider accepted last email";
  }

  if (latest.lastError === "mailer_not_configured") {
    return "Mailer unavailable";
  }

  if (latest.lastError === "mail_auth_failed") {
    return "Authentication failed";
  }

  return "Last delivery failed";
};

const processingStatus = async (db: DatabaseClient, now: Date) => {
  const current = await db.orm.public.Job.select("leaseExpiresAt")
    .where({ status: "processing" })
    .orderBy((job) => job.leaseExpiresAt.asc())
    .first();

  if (!current) {
    return "Idle";
  }

  if (current.leaseExpiresAt !== null && current.leaseExpiresAt <= now) {
    return "Expired lease";
  }

  return "Running";
};

const incidentKey = "health.open_incidents";

const backupSetting = (settingKey: string) =>
  metric(async (db) => {
    const row = await db.orm.public.SystemSetting.where({ settingKey }).first();

    return Schema.is(Schema.String)(row?.settingValue)
      ? row.settingValue
      : null;
  });

const health: EmailQueueRepositoryContract["health"] = {
  lock: metric(async (db) => {
    await db.execute(
      db.raw
        .sql`SELECT pg_advisory_xact_lock(hashtext('catalyst-system-health'))`
        .affectedCount()
        .build()
    );
  }),
  open: metric(async (db) => {
    const row = await db.orm.public.SystemSetting.where({
      settingKey: incidentKey,
    }).first();

    return Schema.is(Schema.Array(Schema.String))(row?.settingValue)
      ? row.settingValue
      : [];
  }),
  save: (open, alerts) =>
    metric(async (db) => {
      await db.orm.public.SystemSetting.upsert({
        create: { settingKey: incidentKey, settingValue: [...open] },
        update: { settingValue: [...open] },
        conflictOn: ["settingKey"],
      });

      if (!alerts.length) {
        return;
      }

      const admins = await db.orm.public.User.select("id")
        .where({ role: "admin", status: "active", archivedAt: null })
        .all();

      await db.orm.public.Notification.createAll(
        admins.flatMap((admin) =>
          alerts.map((alert) => ({
            recipientId: admin.id,
            slug: crypto.randomUUID(),
            notificationType: "announcement" as const,
            subjectType: "system_health",
            subjectSlug: alert.code,
            title: alert.title,
            body: "Review System Health in the Admin portal.",
          }))
        )
      );
    }),
  backupFailure: backupSetting("backup.last_failure_at"),
  repeated: metric(async (db) => {
    const jobs = await db.orm.public.Job.select("status")
      .where((job) =>
        and(
          job.jobType.eq("email_notification"),
          job.status.in(["completed", "failed", "retry"]),
          or(job.lastError.eq(null), job.lastError.neq("quota"))
        )
      )
      .orderBy([(job) => job.updatedAt.desc(), (job) => job.id.desc()])
      .limit(3)
      .all();

    if (!jobs.length) {
      return null;
    }

    return jobs.length === 3 && jobs.every((job) => job.status !== "completed");
  }),
  database: metric(async (db) => {
    await db.query(
      db.raw.sql`SELECT 1 AS "ok"`.returnsRow({ ok: "pg/int4@1" }).build()
    );

    return "Connected";
  }),
  storageBytes: metric(async (db) => {
    const sizes = await db.orm.public.File.aggregate((aggregate) => ({
      total: aggregate.sum("sizeBytes"),
    }));

    return String(sizes.total ?? 0n);
  }),
  backup: backupSetting("backup.last_success_at"),
  queued: metric(async (db) => {
    const rows = await db.orm.public.Job.where((job) =>
      and(
        job.jobType.eq("email_notification"),
        job.status.in(["pending", "retry"])
      )
    ).aggregate((aggregate) => ({ total: aggregate.count() }));

    return rows.total;
  }),
  failed: metric(async (db) => {
    const rows = await db.orm.public.Job.where({
      jobType: "email_notification",
      status: "failed",
    }).aggregate((aggregate) => ({ total: aggregate.count() }));

    return rows.total;
  }),
  processing: (now: Date) =>
    metric(async (db) => await processingStatus(db, now)),
  email: (now: Date) => metric(async (db) => await mailStatus(db, now)),
  used: (now: Date) =>
    metric(async (db) => {
      const rows = await countUsed(db, philippineDayStart(now));
      const decoded = Schema.decodeUnknownOption(usedSchema)(rows[0]);

      return Option.isSome(decoded) ? decoded.value.used : null;
    }),
};

export const createPrismaEmailQueueRepository = () =>
  ({
    health,
    prepareInterviewReminder: (job, now) =>
      withActiveDatabase((db) =>
        dbCall(
          "read_notice_queue",
          async () => await prepareReminder(db, job, now)
        )
      ),
    acquireLock: withActiveDatabase((db) =>
      dbCall("read_notice_queue", async () => {
        await db.execute(
          db.raw
            .sql`SELECT pg_advisory_xact_lock(hashtext('catalyst-email-queue'))`
            .affectedCount()
            .build()
        );
      }).pipe(Effect.asVoid)
    ),
    claimDueJobs: (input) =>
      withActiveDatabase((db) => claimDueJobsImpl(db, input)),
    recordOutcome: (input) =>
      withActiveDatabase((db) => recordOutcomeImpl(db, input)),
    releaseClaimed: (input) =>
      withActiveDatabase((db) => releaseClaimedImpl(db, input)),
    resolveDailyLimit: (override) =>
      withActiveDatabase((db) => resolveDailyLimitImpl(db, override)),
    setDailyLimit: (limit) =>
      withActiveDatabase((db) => setDailyLimitImpl(db, limit)),
  }) satisfies EmailQueueRepositoryContract;
