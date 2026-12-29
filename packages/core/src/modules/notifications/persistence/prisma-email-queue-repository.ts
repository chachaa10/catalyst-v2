import { Prisma } from "@catalyst-v2/db/generated";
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
import type { DatabaseClient } from "@core/shared/transaction";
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

const prioritySql = Prisma.sql`CASE
  WHEN "subject_type" IN (${Prisma.join([...authenticationEmailSubjectTypes])}) THEN 0
  WHEN "payload"->>'category' IN ('authentication', 'recovery') THEN 0
  WHEN "subject_type" = 'activation' THEN 2
  WHEN "payload"->>'template' IN (${Prisma.join([...routineNoticeTemplates])}) THEN 3
  ELSE 1
END`;

const dueSql = (now: Date) => Prisma.sql`(
  (
    "status" IN ('pending'::"JobStatus", 'retry'::"JobStatus")
    AND ("next_attempt_at" IS NULL OR "next_attempt_at" <= ${now})
  )
  OR (
    "status" = 'processing'::"JobStatus"
    AND ("lease_expires_at" IS NULL OR "lease_expires_at" <= ${now})
    AND ("next_attempt_at" IS NULL OR "next_attempt_at" <= ${now})
  )
)`;

const countUsed = async (db: DatabaseClient, day: Date) => {
  const rows = await db.$queryRaw<unknown[]>(Prisma.sql`
    SELECT COUNT(*)::int AS "used"
    FROM "jobs"
    WHERE "job_type" = 'email_notification'::"JobType"
      AND "subject_type" NOT IN (${Prisma.join([...authenticationEmailSubjectTypes])})
      AND COALESCE("payload"->>'category', '') NOT IN ('authentication', 'recovery')
      AND (
        ("status" = 'completed'::"JobStatus" AND "completed_at" >= ${day})
        OR "status" = 'processing'::"JobStatus"
        OR ("last_error" = 'uncertain' AND "updated_at" >= ${day})
      )
  `);

  return rows;
};

const reclaimStaleJobs = async (
  db: DatabaseClient,
  input: { maxAttempts: number; now: Date }
) => {
  await db.$executeRaw`
    UPDATE "jobs"
    SET "status" = 'failed'::"JobStatus",
        "lease_expires_at" = NULL,
        "next_attempt_at" = NULL,
        "last_error" = COALESCE("last_error", ${maxAttemptsError}),
        "updated_at" = ${input.now}
    WHERE "job_type" = 'email_notification'::"JobType"
      AND "attempts" >= ${input.maxAttempts}
      AND (
        (
          "status" = 'processing'::"JobStatus"
          AND ("lease_expires_at" IS NULL OR "lease_expires_at" <= ${input.now})
        )
        OR (
          "status" IN ('pending'::"JobStatus", 'retry'::"JobStatus")
          AND ("next_attempt_at" IS NULL OR "next_attempt_at" <= ${input.now})
        )
      )
  `;

  await db.job.updateMany({
    data: { leaseExpiresAt: null },
    where: {
      jobType: "email_notification",
      leaseExpiresAt: { lte: input.now },
      status: "completed",
    },
  });
};

const quotaPaused = async (db: DatabaseClient, now: Date) =>
  (await db.job.findFirst({
    select: { id: true },
    where: {
      jobType: "email_notification",
      lastError: "quota",
      nextAttemptAt: { gt: now },
    },
  })) !== null;

const minPriorityFor = async (
  db: DatabaseClient,
  input: {
    maxAttempts: number;
    now: Date;
    remaining: number;
  }
) => {
  const rows = await db.$queryRaw<unknown[]>(Prisma.sql`
    SELECT (${prioritySql}) AS "priority"
    FROM "jobs"
    WHERE "job_type" = 'email_notification'::"JobType"
      AND "attempts" < ${input.maxAttempts}
      AND ${dueSql(input.now)}
      AND ((${prioritySql}) = 0 OR ${input.remaining} > 0)
    ORDER BY 1 ASC
    LIMIT 1
  `);

  return rows;
};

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
      ? Prisma.sql``
      : Prisma.sql`AND "subject_type" IN (${Prisma.join([...subjectTypes])})`;

  const excludeSubjectFilter =
    excludeSubjectTypes === undefined || excludeSubjectTypes.length === 0
      ? Prisma.sql``
      : Prisma.sql`AND "subject_type" NOT IN (${Prisma.join([...excludeSubjectTypes])})`;

  const subjectIdFilter =
    input.subjectId === undefined
      ? Prisma.sql``
      : Prisma.sql`AND "subject_id" = ${input.subjectId}`;

  return await db.$queryRaw<unknown[]>(Prisma.sql`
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
      AND ${dueSql(input.now)}
      AND ((${prioritySql}) = ${input.minPriority})
      AND ((${prioritySql}) = 0 OR ${input.remaining} > 0)
      ${subjectFilter}
      ${excludeSubjectFilter}
      ${subjectIdFilter}
    ORDER BY
      COALESCE("next_attempt_at", '-infinity'::timestamptz) ASC,
      "created_at" ASC,
      "id" ASC
    LIMIT ${claimLimit}
    FOR UPDATE
  `);
};

const claimDueJobsImpl = (db: DatabaseClient, input: EmailQueueClaimInput) =>
  Effect.gen(function* claimDueJobsEffect() {
    const paused = yield* dbCall("read_notice_queue", async () => {
      await db.$executeRaw`SELECT pg_advisory_xact_lock(hashtext('catalyst-email-queue'))`;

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
      Schema.decodeUnknownResult(Schema.Array(usedSchema))(usedRows)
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
      Schema.decodeUnknownResult(Schema.Array(prioritySchema))(minRows)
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
      Schema.decodeUnknownResult(Schema.Array(queueRowSchema))(dueRows)
    );

    if (selected.length === 0) {
      return [];
    }

    const ids = selected.map((row) => row.id);

    yield* dbCall("read_notice_queue", async () => {
      await db.job.updateMany({
        data: {
          attempts: { increment: 1 },
          lastError: null,
          leaseExpiresAt: input.leaseExpiresAt,
          nextAttemptAt: null,
          status: "processing",
          updatedAt: input.now,
        },
        where: { id: { in: ids } },
      });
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
    await db.job.updateMany({
      data: {
        completedAt: input.status === "completed" ? input.now : null,
        lastError: failed ? (input.lastError ?? "unknown") : null,
        leaseExpiresAt:
          input.status === "completed" && input.releaseLease !== true
            ? input.leaseExpiresAt
            : null,
        nextAttemptAt:
          input.status === "retry" ? (input.nextAttemptAt ?? null) : null,
        status: input.status,
      },
      where: {
        id: input.jobId,
        leaseExpiresAt: input.leaseExpiresAt,
        status: { in: ["processing", "completed"] },
      },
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
      await db.job.updateMany({
        data: {
          attempts: { decrement: 1 },
          leaseExpiresAt: null,
          status: "pending",
          updatedAt: input.now,
        },
        where: {
          id: { in: [...input.ids] },
          leaseExpiresAt: input.leaseExpiresAt,
          status: "processing",
        },
      });
    });
  });

const resolveDailyLimitImpl = (db: DatabaseClient, override?: number) => {
  if (override !== undefined) {
    return Effect.succeed(normalizedEmailDailyBulkLimit(override));
  }

  return dbCall("read_notice_queue", async () => {
    const setting = await db.systemSetting.findUnique({
      select: { settingValue: true },
      where: { settingKey: "email.daily_limit" },
    });

    return dailyBulkLimitFromSetting(setting?.settingValue);
  });
};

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

  const round = await db.interviewRound.findFirst({
    where: {
      slug: payload.roundSlug,
      scheduleVersion: payload.scheduleVersion,
      applicationId: job.subjectId,
      application: { slug: applicationSlug },
      startsAt: { gt: now },
      cancelledAt: null,
      attendanceOutcome: null,
    },
    select: { startsAt: true },
  });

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

  const recipient = await db.user.findFirst({
    where: {
      id: recipientId,
      role:
        payload.template === "student_interview_reminder"
          ? "student"
          : "company_representative",
      status: "active",
      archivedAt: null,
      banned: { not: true },
    },
    select: { email: true },
  });

  if (recipient === null) {
    return null;
  }

  const slug = `interview-reminder-${String(job.id)}`;
  await db.notification.upsert({
    where: { slug },
    update: {},
    create: {
      ...noticeContentOf(payload),
      slug,
      recipientId,
      subjectSlug: applicationSlug,
      subjectType: "application",
    },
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

  const latest = await db.job.findFirst({
    where: {
      jobType: "email_notification",
      status: { in: ["completed", "failed", "retry"] },
    },
    orderBy: [{ updatedAt: "desc" }, { id: "desc" }],
    select: { status: true, lastError: true },
  });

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
  const current = await db.job.findFirst({
    where: { status: "processing" },
    orderBy: { leaseExpiresAt: "asc" },
    select: { leaseExpiresAt: true },
  });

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
    const row = await db.systemSetting.findUnique({ where: { settingKey } });

    return Schema.is(Schema.String)(row?.settingValue)
      ? row.settingValue
      : null;
  });

const health: EmailQueueRepositoryContract["health"] = {
  lock: metric(async (db) => {
    await db.$executeRaw`SELECT pg_advisory_xact_lock(hashtext('catalyst-system-health'))`;
  }),
  open: metric(async (db) => {
    const row = await db.systemSetting.findUnique({
      where: { settingKey: incidentKey },
    });

    return Schema.is(Schema.Array(Schema.String))(row?.settingValue)
      ? row.settingValue
      : [];
  }),
  save: (open, alerts) =>
    metric(async (db) => {
      await db.systemSetting.upsert({
        where: { settingKey: incidentKey },
        create: { settingKey: incidentKey, settingValue: [...open] },
        update: { settingValue: [...open] },
      });

      if (!alerts.length) {
        return;
      }

      const admins = await db.user.findMany({
        where: { role: "admin", status: "active", archivedAt: null },
        select: { id: true },
      });

      await db.notification.createMany({
        data: admins.flatMap((admin) =>
          alerts.map((alert) => ({
            recipientId: admin.id,
            slug: crypto.randomUUID(),
            notificationType: "announcement" as const,
            subjectType: "system_health",
            subjectSlug: alert.code,
            title: alert.title,
            body: "Review System Health in the Admin portal.",
          }))
        ),
      });
    }),
  backupFailure: backupSetting("backup.last_failure_at"),
  repeated: metric(async (db) => {
    const jobs = await db.job.findMany({
      where: {
        jobType: "email_notification",
        status: { in: ["completed", "failed", "retry"] },
        OR: [{ lastError: null }, { lastError: { not: "quota" } }],
      },
      orderBy: [{ updatedAt: "desc" }, { id: "desc" }],
      take: 3,
      select: { status: true },
    });

    if (!jobs.length) {
      return null;
    }

    return jobs.length === 3 && jobs.every((job) => job.status !== "completed");
  }),
  database: metric(async (db) => {
    await db.$queryRaw`SELECT 1`;

    return "Connected";
  }),
  storageBytes: metric(async (db) => {
    const sizes = await db.file.aggregate({ _sum: { sizeBytes: true } });

    return String(sizes._sum.sizeBytes ?? 0n);
  }),
  backup: backupSetting("backup.last_success_at"),
  queued: metric(
    async (db) =>
      await db.job.count({
        where: {
          jobType: "email_notification",
          status: { in: ["pending", "retry"] },
        },
      })
  ),
  failed: metric(
    async (db) =>
      await db.job.count({
        where: { jobType: "email_notification", status: "failed" },
      })
  ),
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
        await db.$executeRaw`SELECT pg_advisory_xact_lock(hashtext('catalyst-email-queue'))`;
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
  }) satisfies EmailQueueRepositoryContract;
