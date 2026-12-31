import { inviteStaff } from "@catalyst-v2/core/identity";
import type { AppServices } from "@catalyst-v2/core/layers";
import { NoticeMailer } from "@catalyst-v2/core/notifications";
import type { Database } from "@catalyst-v2/db";
import {
  closeTestDatabase,
  seedAdmin,
  withTestDatabase,
} from "@test/integration/harness";
import { Cause, Effect, Exit, Layer } from "effect";
import { afterAll, describe, expect, it, vi } from "vite-plus/test";

interface SentEmail {
  readonly idempotencyKey: string;
  readonly kind: "mail" | "notice";
  readonly subject: string;
  readonly to: string;
}

type ServerRun = <A, E>(effect: Effect.Effect<A, E, AppServices>) => Promise<A>;

interface Harness {
  db: Database | undefined;
  events: SentEmail[];
  run: ServerRun | undefined;
}

const harness = vi.hoisted<Harness>(() => ({
  db: undefined,
  events: [],
  run: undefined,
}));

const specs = vi.hoisted(() => ({
  adminServer: "@/lib/server/admin.server.js",
  effectResult: "#lib/server/effect-result.server.ts",
  env: "@/env.server",
  mail: "#lib/mail.server.ts",
}));

vi.mock(import(specs.env), () => ({
  ENV: {
    BETTER_AUTH_SECRET: "email-worker-test-secret-000000000001",
    BETTER_AUTH_URL: "https://catalyst.example.test",
  },
}));

vi.mock(import(specs.adminServer), () => ({
  appErrorMessage: () => "The request failed.",
  requireAdmin: () => {
    throw new Error("requireAdmin is not used by this test");
  },
}));

vi.mock(import(specs.effectResult), () => ({
  runServerEffect: async <A, E>(effect: Effect.Effect<A, E, AppServices>) => {
    const { run } = harness;

    if (run === undefined) {
      throw new Error("Server effect harness is not configured");
    }

    const exit = await Effect.runPromiseExit(
      Effect.promise(async () => await run(effect))
    );

    return Exit.isSuccess(exit)
      ? { ok: true as const, value: exit.value }
      : { error: Cause.squash(exit.cause), ok: false as const };
  },
}));

vi.mock(import(specs.mail), () => ({
  MailError: class MailError extends Error {
    readonly code = "test_mail";
    readonly retryable = false;

    constructor(options?: { message?: string }) {
      super(options?.message ?? "mail failed");
      this.name = "MailError";
    }
  },
  classifyMailError: () => "transient" as const,
  sendMail: async (
    message: { subject: string; text: string; to: string },
    options?: { idempotencyKey?: string }
  ) => {
    harness.events.push({
      idempotencyKey: options?.idempotencyKey ?? "",
      kind: "mail",
      subject: message.subject,
      to: message.to,
    });
    await Promise.resolve();
  },
}));

const relayPolicy = {
  baseDelay: "1 millis",
  retries: 0,
  timeout: "100 millis",
} as const;

const noticeMailerLayer = Layer.succeed(
  NoticeMailer,
  NoticeMailer.of({
    send: (message, options) =>
      Effect.sync(() => {
        harness.events.push({
          idempotencyKey: options?.idempotencyKey ?? "",
          kind: "notice",
          subject: message.subject,
          to: message.to,
        });
      }),
  })
);

const withHarness = async (
  body: (input: { db: Database; run: ServerRun }) => Promise<void>
) => {
  harness.events = [];

  await withTestDatabase(
    async ({ db, run }) => {
      harness.db = db;
      harness.run = run;

      try {
        await body({ db, run });
      } finally {
        harness.db = undefined;
        harness.run = undefined;
      }
    },
    { noticeMailer: noticeMailerLayer, noticeMailerPolicy: relayPolicy }
  );
};

const seedNoticeJob = async (
  db: Database,
  recipientId: string,
  input: {
    attempts?: number;
    leaseExpiresAt?: Date | null;
    nextAttemptAt?: Date | null;
    slug: string;
    status?: "pending" | "processing" | "retry";
    template: string;
  }
) => {
  const notification = await db.orm.public.Notification.create({
    body: "Notice body",
    notificationType:
      input.template === "student_announcement" ? "announcement" : "deadline",
    recipientId: BigInt(recipientId),
    slug: input.slug,
    title: `Notice ${input.slug}`,
  });

  return await db.orm.public.Job.create({
    attempts: input.attempts ?? 0,
    idempotencyKey: `notification:${input.slug}`,
    jobType: "email_notification",
    leaseExpiresAt: input.leaseExpiresAt ?? null,
    nextAttemptAt: input.nextAttemptAt ?? null,
    payload: {
      recipientEmail: "recipient@test.local",
      template: input.template,
      variables: {},
    },
    status: input.status ?? "pending",
    subjectId: notification.id,
    subjectSlug: notification.slug,
    subjectType: "notification",
  });
};

const { runEmailWorker } = await import("@/lib/server/email-worker.server.ts");

const { createStudentAccountsWithMail } =
  await import("@/lib/server/ojt/admin-extract.server.ts");

const workerRoute =
  await import("@/routes/api/internal/email-worker/+server.ts");

describe("durable email worker", () => {
  afterAll(async () => {
    await closeTestDatabase();
  });

  it("drains recovery, urgent notice, activation invite, and routine notice in priority order", async () => {
    await withHarness(async ({ db, run }) => {
      const { actor } = await seedAdmin(db);
      const now = new Date("2030-01-01T01:00:00.000Z");

      await run(
        inviteStaff({
          actor,
          email: "worker-adviser@test.local",
          name: "Worker Adviser",
          role: "adviser",
        })
      );

      await seedNoticeJob(db, actor.userId, {
        nextAttemptAt: now,
        slug: "worker-routine",
        template: "student_announcement",
      });
      await seedNoticeJob(db, actor.userId, {
        nextAttemptAt: now,
        slug: "worker-urgent",
        template: "admin_data_request",
      });

      const recovery = await db.orm.public.Job.create({
        idempotencyKey: "recovery:worker-test",
        jobType: "email_notification",
        nextAttemptAt: now,
        payload: {
          recipientEmail: "recovery@test.local",
          temporaryPassword: "TempPass123!",
        },
        status: "pending",
        subjectId: BigInt(actor.userId),
        subjectType: "assisted_recovery",
      });

      const result = await runEmailWorker({ now });

      expect(result).toMatchObject({
        ok: true,
        value: { failed: 0, invitations: 1, notices: 2, other: 1, sent: 4 },
      });
      expect(
        harness.events.map((event) => ({
          kind: event.kind,
          subject: event.subject,
          to: event.to,
        }))
      ).toStrictEqual([
        {
          kind: "notice",
          subject: "Your Catalyst OJT recovery password",
          to: "recovery@test.local",
        },
        {
          kind: "notice",
          subject: "Notice worker-urgent",
          to: "recipient@test.local",
        },
        {
          kind: "mail",
          subject: "Activate your Catalyst account",
          to: "worker-adviser@test.local",
        },
        {
          kind: "notice",
          subject: "Notice worker-routine",
          to: "recipient@test.local",
        },
      ]);

      const recoveryJob = await db.orm.public.Job.where({
        id: recovery.id,
      }).firstOrThrow();

      const jobs = await db.orm.public.Job.where({
        jobType: "email_notification",
      }).all();

      expect({
        allCompleted: jobs.every((job) => job.status === "completed"),
        recoveryIdempotencyKey: recoveryJob.idempotencyKey,
        recoveryStatus: recoveryJob.status,
      }).toStrictEqual({
        allCompleted: true,
        recoveryIdempotencyKey: "recovery:worker-test",
        recoveryStatus: "completed",
      });

      const again = await runEmailWorker({
        now: new Date(now.getTime() + 60_000),
      });

      expect(again).toStrictEqual({
        ok: true,
        value: {
          failed: 0,
          invitations: 0,
          notices: 0,
          other: 0,
          rounds: 1,
          sent: 0,
        },
      });
      expect(harness.events).toHaveLength(4);
    });
  });

  it("reclaims stale processing leases after restart and fails exhausted jobs", async () => {
    await withHarness(async ({ db }) => {
      const { actor } = await seedAdmin(db);
      const now = new Date("2030-01-01T01:00:00.000Z");
      const expiredLease = new Date(now.getTime() - 60_000);
      const liveLease = new Date(now.getTime() + 300_000);

      const stale = await seedNoticeJob(db, actor.userId, {
        attempts: 1,
        leaseExpiresAt: expiredLease,
        nextAttemptAt: now,
        slug: "stale-lease",
        status: "processing",
        template: "admin_data_request",
      });

      const exhausted = await seedNoticeJob(db, actor.userId, {
        attempts: 5,
        leaseExpiresAt: expiredLease,
        nextAttemptAt: now,
        slug: "stale-max",
        status: "processing",
        template: "admin_data_request",
      });

      const active = await seedNoticeJob(db, actor.userId, {
        attempts: 1,
        leaseExpiresAt: liveLease,
        nextAttemptAt: now,
        slug: "live-lease",
        status: "processing",
        template: "admin_data_request",
      });

      const first = await runEmailWorker({ now });

      expect(first).toMatchObject({
        ok: true,
        value: { failed: 0, invitations: 0, notices: 1, other: 0, sent: 1 },
      });
      expect(harness.events).toHaveLength(1);

      const staleJob = await db.orm.public.Job.where({
        id: stale.id,
      }).firstOrThrow();

      const exhaustedJob = await db.orm.public.Job.where({
        id: exhausted.id,
      }).firstOrThrow();

      const activeJob = await db.orm.public.Job.where({
        id: active.id,
      }).firstOrThrow();

      expect({
        active: {
          leaseExpiresAt: activeJob.leaseExpiresAt,
          status: activeJob.status,
        },
        exhausted: {
          lastError: exhaustedJob.lastError,
          leaseExpiresAt: exhaustedJob.leaseExpiresAt,
          status: exhaustedJob.status,
        },
        stale: {
          attempts: staleJob.attempts,
          leaseExpiresAt: staleJob.leaseExpiresAt,
          status: staleJob.status,
        },
      }).toStrictEqual({
        active: { leaseExpiresAt: liveLease, status: "processing" },
        exhausted: {
          lastError: "max attempts exceeded",
          leaseExpiresAt: null,
          status: "failed",
        },
        stale: { attempts: 2, leaseExpiresAt: null, status: "completed" },
      });

      await runEmailWorker({ now: new Date(now.getTime() + 60_000) });

      expect(harness.events).toHaveLength(1);
    });
  });

  it("queues student account activation jobs without sending mail in the request", async () => {
    await withHarness(async ({ db }) => {
      const { actor, institutionId } = await seedAdmin(db);

      const student = await db.orm.public.User.create({
        email: "queued-student@test.local",
        givenName: "Queued",
        institutionId: BigInt(institutionId),
        name: "Queued Student",
        role: "student",
        slug: "queued-student",
        status: "pending_activation",
        surname: "Student",
      });

      await db.orm.public.StudentProfile.create({
        studentId: "20300001",
        userId: student.id,
      });

      const result = await createStudentAccountsWithMail(actor, [
        "queued-student",
      ]);

      expect(result).toMatchObject({
        batch: { created: 1, mailed: 1, skipped: 0 },
        ok: true,
        unchanged: false,
      });
      expect(harness.events).toStrictEqual([]);

      const job = await db.orm.public.Job.where({
        subjectId: student.id,
        subjectType: "activation",
      }).first();

      expect(job).toMatchObject({
        status: "pending",
        subjectType: "activation",
        idempotencyKey: `activation:${String(student.id)}`,
      });

      const now = new Date("2030-01-01T01:00:00.000Z");
      const worker = await runEmailWorker({ now });

      expect(worker).toMatchObject({
        ok: true,
        value: { failed: 0, invitations: 1, sent: 1 },
      });
      expect(
        harness.events.map((event) => ({
          kind: event.kind,
          subject: event.subject,
          to: event.to,
        }))
      ).toStrictEqual([
        {
          kind: "mail",
          subject: "Activate your Catalyst account",
          to: "queued-student@test.local",
        },
      ]);
    });
  });

  it("serves the scheduled worker route only with the worker secret", async () => {
    await withHarness(async ({ db }) => {
      const { actor } = await seedAdmin(db);

      await seedNoticeJob(db, actor.userId, {
        nextAttemptAt: new Date("2020-01-01T00:00:00.000Z"),
        slug: "route-notice",
        template: "admin_data_request",
      });

      await db.orm.public.SystemSetting.create({
        settingKey: "backup.last_failure_at",
        settingValue: "2025-01-01T00:00:00Z",
      });

      const unauthorized = await workerRoute.POST({
        request: new Request("http://localhost/api/internal/email-worker", {
          method: "POST",
        }),
      });

      const alerts = { subjectType: "system_health", subjectSlug: "backup" };
      await expect(
        db.orm.public.Notification.where(alerts).aggregate((a) => ({
          total: a.count(),
        }))
      ).resolves.toStrictEqual({ total: 0 });

      const authorized = await workerRoute.POST({
        request: new Request("http://localhost/api/internal/email-worker", {
          headers: {
            "x-catalyst-worker-secret": "email-worker-test-secret-000000000001",
          },
          method: "POST",
        }),
      });

      const alertsRows = await db.orm.public.Notification.where(
        alerts
      ).aggregate((a) => ({ total: a.count() }));

      expect({
        alerts: alertsRows.total,
        events: harness.events.length,
        unauthorizedStatus: unauthorized.status,
        authorizedStatus: authorized.status,
      }).toStrictEqual({
        alerts: 1,
        events: 1,
        unauthorizedStatus: 401,
        authorizedStatus: 200,
      });
    });
  });
});
