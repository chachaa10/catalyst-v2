import type { ResiliencePolicy } from "@catalyst-v2/core/layers";
import {
  NoticeMailer,
  badAddressReason,
  listNoticesByStatus,
  noticeMaxAttempts,
  noticeRetryDelaysMinutes,
  notificationUnavailableError,
  relayDueNotices,
} from "@catalyst-v2/core/notifications";
import type { Database } from "@catalyst-v2/db";
import { Effect, Exit, Layer } from "effect";
import { afterAll, describe, expect, it } from "vite-plus/test";

import { closeTestDatabase, seedAdmin, withTestDatabase } from "./harness";

const leaseMs = 5 * 60_000;

const relayPolicy = {
  baseDelay: "1 millis",
  retries: 0,
  timeout: "100 millis",
} as const satisfies ResiliencePolicy;

const seedNoticeJob = async (
  db: Database,
  adminId: string,
  input: {
    attempts?: number;
    body?: string;
    email: string;
    idempotencyKey: string;
    leaseExpiresAt?: Date;
    nextAttemptAt?: Date | null;
    slug: string;
    status?: "failed" | "pending" | "processing" | "retry";
    subject?: string;
  }
) => {
  const notification = await db.notification.create({
    data: {
      body: input.body ?? "Notice body text",
      notificationType: "deadline",
      recipientId: BigInt(adminId),
      slug: input.slug,
      title: input.subject ?? "Notice subject",
    },
  });

  const job = await db.job.create({
    data: {
      attempts: input.attempts ?? 0,
      idempotencyKey: input.idempotencyKey,
      jobType: "email_notification",
      leaseExpiresAt: input.leaseExpiresAt ?? null,
      nextAttemptAt: input.nextAttemptAt ?? null,
      payload: {
        recipientEmail: input.email,
        template: "admin_data_request",
        variables: {},
      },
      status: input.status ?? "pending",
      subjectId: notification.id,
      subjectSlug: notification.slug,
      subjectType: "notification",
    },
  });

  return { job, notification };
};

const recordingMailer = (sent: string[]) =>
  Layer.succeed(
    NoticeMailer,
    NoticeMailer.of({
      send: (message) =>
        Effect.sync(() => {
          sent.push(message.to);
        }),
    })
  );

describe("notice outbox relay", () => {
  afterAll(async () => {
    await closeTestDatabase();
  });

  it("claims only due jobs and leaves leased jobs to their worker", async () => {
    const sent: string[] = [];

    await withTestDatabase(
      async ({ db, run }) => {
        const { actor } = await seedAdmin(db);
        const now = new Date("2026-06-01T12:00:00.000Z");

        const due = await seedNoticeJob(db, actor.userId, {
          email: "due@test.local",
          idempotencyKey: "notification:due",
          nextAttemptAt: null,
          slug: "relay-due",
        });

        const future = await seedNoticeJob(db, actor.userId, {
          email: "future@test.local",
          idempotencyKey: "notification:future",
          nextAttemptAt: new Date(now.getTime() + 3_600_000),
          slug: "relay-future",
        });

        const leased = await seedNoticeJob(db, actor.userId, {
          attempts: 1,
          email: "leased@test.local",
          idempotencyKey: "notification:leased",
          leaseExpiresAt: new Date(now.getTime() + 60_000),
          nextAttemptAt: now,
          slug: "relay-leased",
          status: "processing",
        });

        const result = await run(relayDueNotices({ now }));

        const [dueJob, futureJob, leasedJob] = await Promise.all([
          db.job.findUniqueOrThrow({ where: { id: due.job.id } }),
          db.job.findUniqueOrThrow({ where: { id: future.job.id } }),
          db.job.findUniqueOrThrow({ where: { id: leased.job.id } }),
        ]);

        expect({
          due: {
            attempts: dueJob.attempts,
            completedAt: dueJob.completedAt?.toISOString(),
            leaseExpiresAt: dueJob.leaseExpiresAt,
            status: dueJob.status,
          },
          future: {
            attempts: futureJob.attempts,
            leaseExpiresAt: futureJob.leaseExpiresAt,
            status: futureJob.status,
          },
          leased: {
            attempts: leasedJob.attempts,
            leaseExpiresAt: leasedJob.leaseExpiresAt?.toISOString(),
            status: leasedJob.status,
          },
          result,
          sent,
        }).toStrictEqual({
          due: {
            attempts: 1,
            completedAt: now.toISOString(),
            leaseExpiresAt: null,
            status: "completed",
          },
          future: {
            attempts: 0,
            leaseExpiresAt: null,
            status: "pending",
          },
          leased: {
            attempts: 1,
            leaseExpiresAt: new Date(now.getTime() + 60_000).toISOString(),
            status: "processing",
          },
          result: { failed: 0, sent: 1 },
          sent: ["due@test.local"],
        });
      },
      { noticeMailer: recordingMailer(sent), noticeMailerPolicy: relayPolicy }
    );
  });

  it("schedules a retry with backoff on a transient failure", async () => {
    let calls = 0;

    const mailer = Layer.succeed(
      NoticeMailer,
      NoticeMailer.of({
        send: () =>
          Effect.sync(() => {
            calls += 1;
          }).pipe(
            Effect.andThen(
              Effect.fail(
                notificationUnavailableError({
                  detail: "smtp timeout",
                  reason: "mail_delivery_failed",
                  transient: true,
                })
              )
            )
          ),
      })
    );

    await withTestDatabase(
      async ({ db, run }) => {
        const { actor } = await seedAdmin(db);
        const now = new Date("2026-06-01T12:00:00.000Z");

        const seeded = await seedNoticeJob(db, actor.userId, {
          email: "student@test.local",
          idempotencyKey: "notification:retry",
          nextAttemptAt: now,
          slug: "relay-retry",
        });

        const first = await run(relayDueNotices({ now }));
        const [firstDelay, secondDelay] = noticeRetryDelaysMinutes;

        const firstJob = await db.job.findUniqueOrThrow({
          where: { id: seeded.job.id },
        });

        const early = await run(relayDueNotices({ now }));
        const nextNow = new Date(now.getTime() + firstDelay * 60_000);
        const second = await run(relayDueNotices({ now: nextNow }));

        const secondJob = await db.job.findUniqueOrThrow({
          where: { id: seeded.job.id },
        });

        expect({
          calls,
          early,
          first: {
            attempts: firstJob.attempts,
            completedAt: firstJob.completedAt,
            lastError: firstJob.lastError,
            leaseExpiresAt: firstJob.leaseExpiresAt,
            nextAttemptAt: firstJob.nextAttemptAt?.toISOString(),
            status: firstJob.status,
          },
          firstResult: first,
          second: {
            attempts: secondJob.attempts,
            nextAttemptAt: secondJob.nextAttemptAt?.toISOString(),
            status: secondJob.status,
          },
          secondResult: second,
        }).toStrictEqual({
          calls: 2,
          early: { failed: 0, sent: 0 },
          first: {
            attempts: 1,
            completedAt: null,
            lastError: "smtp timeout",
            leaseExpiresAt: null,
            nextAttemptAt: new Date(
              now.getTime() + firstDelay * 60_000
            ).toISOString(),
            status: "retry",
          },
          firstResult: { failed: 1, sent: 0 },
          second: {
            attempts: 2,
            nextAttemptAt: new Date(
              nextNow.getTime() + secondDelay * 60_000
            ).toISOString(),
            status: "retry",
          },
          secondResult: { failed: 1, sent: 0 },
        });
      },
      { noticeMailer: mailer, noticeMailerPolicy: relayPolicy }
    );
  });

  it("records a permanent failure and never retries it", async () => {
    let calls = 0;

    const mailer = Layer.succeed(
      NoticeMailer,
      NoticeMailer.of({
        send: () =>
          Effect.sync(() => {
            calls += 1;
          }).pipe(
            Effect.andThen(
              Effect.fail(
                notificationUnavailableError({
                  detail: "Mailbox refused the notice",
                  reason: "mail_delivery_failed",
                  transient: false,
                })
              )
            )
          ),
      })
    );

    await withTestDatabase(
      async ({ db, run }) => {
        const { actor } = await seedAdmin(db);
        const now = new Date("2026-06-01T12:00:00.000Z");

        const seeded = await seedNoticeJob(db, actor.userId, {
          email: "student@test.local",
          idempotencyKey: "notification:permanent",
          nextAttemptAt: now,
          slug: "relay-permanent",
        });

        const first = await run(relayDueNotices({ now }));

        const failedJob = await db.job.findUniqueOrThrow({
          where: { id: seeded.job.id },
        });

        const later = new Date(now.getTime() + 86_400_000);
        const second = await run(relayDueNotices({ now: later }));

        const afterJob = await db.job.findUniqueOrThrow({
          where: { id: seeded.job.id },
        });

        expect({
          after: {
            attempts: afterJob.attempts,
            nextAttemptAt: afterJob.nextAttemptAt,
            status: afterJob.status,
          },
          calls,
          failed: {
            attempts: failedJob.attempts,
            completedAt: failedJob.completedAt,
            lastError: failedJob.lastError,
            leaseExpiresAt: failedJob.leaseExpiresAt,
            nextAttemptAt: failedJob.nextAttemptAt,
            status: failedJob.status,
          },
          first,
          second,
        }).toStrictEqual({
          after: { attempts: 1, nextAttemptAt: null, status: "failed" },
          calls: 1,
          failed: {
            attempts: 1,
            completedAt: null,
            lastError: "Mailbox refused the notice",
            leaseExpiresAt: null,
            nextAttemptAt: null,
            status: "failed",
          },
          first: { failed: 1, sent: 0 },
          second: { failed: 0, sent: 0 },
        });
      },
      { noticeMailer: mailer, noticeMailerPolicy: relayPolicy }
    );
  });

  it("fails a bad address without sending and does not retry it", async () => {
    const sent: string[] = [];

    await withTestDatabase(
      async ({ db, run }) => {
        const { actor } = await seedAdmin(db);
        const now = new Date("2026-06-01T12:00:00.000Z");

        const seeded = await seedNoticeJob(db, actor.userId, {
          email: "not-an-address",
          idempotencyKey: "notification:bad-address",
          nextAttemptAt: null,
          slug: "relay-bad-address",
        });

        const result = await run(relayDueNotices({ now }));

        const job = await db.job.findUniqueOrThrow({
          where: { id: seeded.job.id },
        });

        expect({
          job: {
            attempts: job.attempts,
            lastError: job.lastError,
            nextAttemptAt: job.nextAttemptAt,
            status: job.status,
          },
          result,
          sent,
        }).toStrictEqual({
          job: {
            attempts: 1,
            lastError: badAddressReason,
            nextAttemptAt: null,
            status: "failed",
          },
          result: { failed: 1, sent: 0 },
          sent: [],
        });
      },
      {
        noticeMailer: recordingMailer(sent),
        noticeMailerPolicy: relayPolicy,
      }
    );
  });

  it("records a successful delivery once and ignores a replay", async () => {
    const sent: string[] = [];

    await withTestDatabase(
      async ({ db, run }) => {
        const { actor } = await seedAdmin(db);
        const now = new Date("2026-06-01T12:00:00.000Z");

        const seeded = await seedNoticeJob(db, actor.userId, {
          email: "student@test.local",
          idempotencyKey: "notification:once",
          nextAttemptAt: now,
          slug: "relay-once",
        });

        const first = await run(relayDueNotices({ now }));

        const completed = await db.job.findUniqueOrThrow({
          where: { id: seeded.job.id },
        });

        const replay = await run(
          relayDueNotices({ now: new Date(now.getTime() + 86_400_000) })
        );

        const replayJob = await db.job.findUniqueOrThrow({
          where: { id: seeded.job.id },
        });

        expect({
          completed: {
            attempts: completed.attempts,
            completedAt: completed.completedAt?.toISOString(),
            lastError: completed.lastError,
            leaseExpiresAt: completed.leaseExpiresAt,
            nextAttemptAt: completed.nextAttemptAt,
            status: completed.status,
          },
          first,
          replay,
          replayJob: {
            attempts: replayJob.attempts,
            completedAt: replayJob.completedAt?.toISOString(),
            status: replayJob.status,
          },
          sent,
        }).toStrictEqual({
          completed: {
            attempts: 1,
            completedAt: now.toISOString(),
            lastError: null,
            leaseExpiresAt: null,
            nextAttemptAt: null,
            status: "completed",
          },
          first: { failed: 0, sent: 1 },
          replay: { failed: 0, sent: 0 },
          replayJob: {
            attempts: 1,
            completedAt: now.toISOString(),
            status: "completed",
          },
          sent: ["student@test.local"],
        });
      },
      {
        noticeMailer: recordingMailer(sent),
        noticeMailerPolicy: relayPolicy,
      }
    );
  });

  it("does not lose a notice when the relay crashes before the mailer call", async () => {
    const deliveredKeys = new Set<string>();
    const receivedKeys: string[] = [];
    const sentTo: string[] = [];
    let calls = 0;

    const mailer = Layer.succeed(
      NoticeMailer,
      NoticeMailer.of({
        send: (message, options) =>
          Effect.sync(() => {
            calls += 1;

            if (calls === 1) {
              throw new Error("simulated crash before the mailer call");
            }

            sentTo.push(message.to);
            receivedKeys.push(options?.idempotencyKey ?? "");
            deliveredKeys.add(options?.idempotencyKey ?? "");
          }).pipe(Effect.as(undefined)),
      })
    );

    await withTestDatabase(
      async ({ db, run }) => {
        const { actor } = await seedAdmin(db);
        const now = new Date("2026-06-01T12:00:00.000Z");

        const seeded = await seedNoticeJob(db, actor.userId, {
          email: "student@test.local",
          idempotencyKey: "notification:crash-before-send",
          nextAttemptAt: now,
          slug: "relay-crash-before-send",
        });

        const first = await run(relayDueNotices({ now }).pipe(Effect.exit));

        const crashedJob = await db.job.findUniqueOrThrow({
          where: { id: seeded.job.id },
        });

        const blocked = await run(relayDueNotices({ now }));
        const callsWhileLeased = calls;
        const resumedAt = new Date(now.getTime() + leaseMs + 1000);
        const resumed = await run(relayDueNotices({ now: resumedAt }));

        const resumedJob = await db.job.findUniqueOrThrow({
          where: { id: seeded.job.id },
        });

        const sentRows = await run(
          listNoticesByStatus({ actor, status: "sent" })
        );

        expect({
          blocked,
          calls,
          callsWhileLeased,
          crashed: {
            attempts: crashedJob.attempts,
            completedAt: crashedJob.completedAt?.toISOString(),
            leaseHeld:
              crashedJob.leaseExpiresAt !== null &&
              crashedJob.leaseExpiresAt.getTime() > now.getTime(),
            status: crashedJob.status,
          },
          delivered: deliveredKeys.size,
          firstFailed: Exit.isFailure(first),
          receivedKeys,
          resumed,
          resumedJob: {
            attempts: resumedJob.attempts,
            completedAt: resumedJob.completedAt?.toISOString(),
            leaseExpiresAt: resumedJob.leaseExpiresAt,
            status: resumedJob.status,
          },
          sentTo,
          sent: sentRows.map((row) => ({
            id: row.id,
            status: row.status,
            attempts: row.attempts,
          })),
        }).toStrictEqual({
          blocked: { failed: 0, sent: 0 },
          calls: 2,
          callsWhileLeased: 1,
          crashed: {
            attempts: 1,
            completedAt: undefined,
            leaseHeld: true,
            status: "processing",
          },
          delivered: 1,
          firstFailed: true,
          receivedKeys: ["notification:crash-before-send"],
          resumed: { failed: 0, sent: 1 },
          resumedJob: {
            attempts: 2,
            completedAt: resumedAt.toISOString(),
            leaseExpiresAt: null,
            status: "completed",
          },
          sentTo: ["student@test.local"],
          sent: [
            {
              attempts: 2,
              id: "relay-crash-before-send",
              status: "sent",
            },
          ],
        });
      },
      { noticeMailer: mailer, noticeMailerPolicy: relayPolicy }
    );
  });

  it("does not send twice when the relay crashes after the mailer call", async () => {
    const deliveredKeys = new Set<string>();
    const receivedKeys: string[] = [];
    const sentTo: string[] = [];
    let calls = 0;

    const mailer = Layer.succeed(
      NoticeMailer,
      NoticeMailer.of({
        send: (message, options) =>
          Effect.sync(() => {
            calls += 1;
            sentTo.push(message.to);
            receivedKeys.push(options?.idempotencyKey ?? "");
            deliveredKeys.add(options?.idempotencyKey ?? "");

            if (calls === 1) {
              throw new Error("simulated crash after the mailer call");
            }
          }).pipe(Effect.as(undefined)),
      })
    );

    await withTestDatabase(
      async ({ db, run }) => {
        const { actor } = await seedAdmin(db);
        const now = new Date("2026-06-01T12:00:00.000Z");

        const seeded = await seedNoticeJob(db, actor.userId, {
          email: "student@test.local",
          idempotencyKey: "notification:crash",
          nextAttemptAt: now,
          slug: "relay-crash",
        });

        const first = await run(relayDueNotices({ now }).pipe(Effect.exit));

        const crashedJob = await db.job.findUniqueOrThrow({
          where: { id: seeded.job.id },
        });

        const blocked = await run(relayDueNotices({ now }));
        const callsWhileLeased = calls;
        const resumedAt = new Date(now.getTime() + leaseMs + 1000);
        const resumed = await run(relayDueNotices({ now: resumedAt }));

        const resumedJob = await db.job.findUniqueOrThrow({
          where: { id: seeded.job.id },
        });

        const sentRows = await run(
          listNoticesByStatus({ actor, status: "sent" })
        );

        expect({
          blocked,
          calls,
          callsWhileLeased,
          crashed: {
            attempts: crashedJob.attempts,
            completedAt: crashedJob.completedAt?.toISOString(),
            leaseHeld:
              crashedJob.leaseExpiresAt !== null &&
              crashedJob.leaseExpiresAt.getTime() > now.getTime(),
            status: crashedJob.status,
          },
          delivered: deliveredKeys.size,
          firstFailed: Exit.isFailure(first),
          receivedKeys,
          resumed,
          resumedJob: {
            attempts: resumedJob.attempts,
            completedAt: resumedJob.completedAt?.toISOString(),
            leaseExpiresAt: resumedJob.leaseExpiresAt,
            status: resumedJob.status,
          },
          sentTo,
          sent: sentRows.map((row) => ({
            id: row.id,
            status: row.status,
            attempts: row.attempts,
          })),
        }).toStrictEqual({
          blocked: { failed: 0, sent: 0 },
          calls: 2,
          callsWhileLeased: 1,
          crashed: {
            attempts: 1,
            completedAt: undefined,
            leaseHeld: true,
            status: "processing",
          },
          delivered: 1,
          firstFailed: true,
          receivedKeys: ["notification:crash", "notification:crash"],
          resumed: { failed: 0, sent: 1 },
          resumedJob: {
            attempts: 2,
            completedAt: resumedAt.toISOString(),
            leaseExpiresAt: null,
            status: "completed",
          },
          sentTo: ["student@test.local", "student@test.local"],
          sent: [{ attempts: 2, id: "relay-crash", status: "sent" }],
        });
      },
      { noticeMailer: mailer, noticeMailerPolicy: relayPolicy }
    );
  });

  it("fails a job that keeps crashing once it reaches the attempt cap", async () => {
    let calls = 0;
    const sentTo: string[] = [];

    const mailer = Layer.succeed(
      NoticeMailer,
      NoticeMailer.of({
        send: (message) =>
          Effect.sync(() => {
            calls += 1;
            sentTo.push(message.to);
            throw new Error("simulated crash before the mailer call");
          }).pipe(Effect.as(undefined)),
      })
    );

    await withTestDatabase(
      async ({ db, run }) => {
        const { actor } = await seedAdmin(db);
        const now = new Date("2026-06-01T12:00:00.000Z");

        const seeded = await seedNoticeJob(db, actor.userId, {
          email: "student@test.local",
          idempotencyKey: "notification:crash-cap",
          nextAttemptAt: now,
          slug: "relay-crash-cap",
        });

        const stepMs = leaseMs + 1000;

        const attemptTimes = Array.from(
          { length: noticeMaxAttempts },
          (...[, index]) => new Date(now.getTime() + index * stepMs)
        );

        const afterCapAt = new Date(now.getTime() + noticeMaxAttempts * stepMs);

        const exits = await run(
          Effect.forEach(
            attemptTimes,
            (attemptAt) =>
              relayDueNotices({ now: attemptAt }).pipe(
                Effect.exit,
                Effect.map(Exit.isFailure)
              ),
            { concurrency: 1 }
          )
        );

        expect(exits).toStrictEqual(
          Array.from({ length: noticeMaxAttempts }, () => true)
        );

        const afterCap = await run(relayDueNotices({ now: afterCapAt }));

        const job = await db.job.findUniqueOrThrow({
          where: { id: seeded.job.id },
        });

        const failedRows = await run(
          listNoticesByStatus({ actor, status: "failed" })
        );

        const later = await run(
          relayDueNotices({ now: new Date(afterCapAt.getTime() + 86_400_000) })
        );

        expect({
          afterCap,
          calls,
          failedRows: failedRows.map((row) => ({
            attempts: row.attempts,
            error: row.error,
            id: row.id,
            status: row.status,
          })),
          job: {
            attempts: job.attempts,
            lastError: job.lastError,
            leaseExpiresAt: job.leaseExpiresAt,
            nextAttemptAt: job.nextAttemptAt,
            status: job.status,
          },
          later,
          sentTo,
        }).toStrictEqual({
          afterCap: { failed: 0, sent: 0 },
          calls: noticeMaxAttempts,
          failedRows: [
            {
              attempts: noticeMaxAttempts,
              error: "max attempts exceeded",
              id: "relay-crash-cap",
              status: "failed",
            },
          ],
          job: {
            attempts: noticeMaxAttempts,
            lastError: "max attempts exceeded",
            leaseExpiresAt: null,
            nextAttemptAt: null,
            status: "failed",
          },
          later: { failed: 0, sent: 0 },
          sentTo: Array.from(
            { length: noticeMaxAttempts },
            () => "student@test.local"
          ),
        });
      },
      { noticeMailer: mailer, noticeMailerPolicy: relayPolicy }
    );
  });
});
