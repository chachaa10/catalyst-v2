import { createAppLayer } from "@catalyst-v2/core/layers";
import {
  NoticeMailer,
  NoticeOutboxRepository,
  deliverNoticeOutbox,
  noticeContentOf,
  recordNoticeDelivery,
  relayDueNotices,
} from "@catalyst-v2/core/notifications";
import type { Database } from "@catalyst-v2/db";
import { createPrismaNoticeOutboxRepository } from "@core/modules/notifications/persistence/prisma-notice-outbox-repository";
import { withTransaction } from "@core/shared/transaction";
import { createPrismaClient } from "@db/index";
import { Deferred, Effect, Layer, ManagedRuntime } from "effect";
import { afterAll, beforeEach, describe, expect, it } from "vite-plus/test";

import { testDatabaseUrl } from "./env";

const leaseMs = 5 * 60_000;

const databaseUrl = testDatabaseUrl();
const seedClient = createPrismaClient({ DATABASE_URL: databaseUrl });
const firstClient = createPrismaClient({ DATABASE_URL: databaseUrl });
const secondClient = createPrismaClient({ DATABASE_URL: databaseUrl });

const firstRuntime = ManagedRuntime.make(createAppLayer(firstClient));
const secondRuntime = ManagedRuntime.make(createAppLayer(secondClient));

const truncateAll = async (client: Database) => {
  const tables = await client.$queryRaw<{ table_name: string }[]>`
    SELECT table_name FROM information_schema.tables
    WHERE table_schema = 'public' AND table_type = 'BASE TABLE'
  `;

  if (tables.length === 0) {
    return;
  }

  const names = tables.map((row) => `"public"."${row.table_name}"`).join(", ");

  await client.$executeRawUnsafe(
    `TRUNCATE TABLE ${names} RESTART IDENTITY CASCADE`
  );
};

const seedRecipient = async (db: Database) => {
  const institution = await db.institution.create({
    data: { name: "Outbox College", slug: "outbox-college" },
  });

  const user = await db.user.create({
    data: {
      email: "outbox-recipient@test.local",
      givenName: "Ada",
      institutionId: institution.id,
      name: "Ada Outbox",
      role: "admin",
      slug: "outbox-recipient",
      status: "active",
      surname: "Tester",
    },
  });

  return { institution, user };
};

const seedOutboxJob = async (
  db: Database,
  recipientId: bigint,
  input: {
    attempts?: number;
    leaseExpiresAt?: Date;
    nextAttemptAt: Date;
    slug: string;
    status?: "completed" | "failed" | "pending" | "processing" | "retry";
  }
) => {
  const content = noticeContentOf({
    template: "admin_data_request",
    variables: {},
  });

  const notification = await db.notification.create({
    data: {
      body: content.body,
      notificationType: content.notificationType,
      recipientId,
      slug: `outbox-notice-${input.slug}`,
      title: content.title,
    },
  });

  const job = await db.job.create({
    data: {
      attempts: input.attempts ?? 0,
      idempotencyKey: `notification:${notification.slug}`,
      jobType: "email_notification",
      leaseExpiresAt: input.leaseExpiresAt ?? null,
      nextAttemptAt: input.nextAttemptAt,
      payload: {
        recipientEmail: "student@test.local",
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

const callCreateNotification = (input: {
  recipientEmail: string;
  relatedId: string | null;
  relatedType: string | null;
  template: string;
  userId: string;
  variables: Record<string, string>;
}) =>
  Effect.gen(function* callCreateNotificationEffect() {
    const repository = yield* NoticeOutboxRepository;

    return yield* withTransaction(repository.createNotification(input));
  });

const callCompleteOutboxEvent = (id: string) =>
  Effect.gen(function* callCompleteOutboxEventEffect() {
    const repository = yield* NoticeOutboxRepository;

    return yield* repository.completeOutboxEvent(id);
  });

const callClaimOutboxEvents = (input: { limit: number; now: Date }) =>
  Effect.gen(function* callClaimOutboxEventsEffect() {
    const repository = yield* NoticeOutboxRepository;

    return yield* repository.claimOutboxEvents(input);
  });

describe("notice outbox concurrency and recovery", () => {
  beforeEach(async () => {
    await truncateAll(seedClient);
  });

  afterAll(async () => {
    await firstRuntime.dispose();
    await secondRuntime.dispose();
    await Promise.all([
      seedClient.$disconnect(),
      firstClient.$disconnect(),
      secondClient.$disconnect(),
    ]);
  });

  it("lets two concurrent outbox workers claim one event only once", async () => {
    const now = new Date("2026-06-01T12:00:00.000Z");
    const { user } = await seedRecipient(seedClient);

    const seeded = await seedOutboxJob(seedClient, user.id, {
      nextAttemptAt: now,
      slug: "race-claim",
    });

    const real = createPrismaNoticeOutboxRepository();
    let claimedEvents = 0;
    let createCalls = 0;

    const tracked = {
      ...real,
      claimOutboxEvents: (input: { limit: number; now: Date }) =>
        real.claimOutboxEvents(input).pipe(
          Effect.tap((events) =>
            Effect.sync(() => {
              claimedEvents += events.length;
            })
          )
        ),
      createNotification: (
        input: Parameters<typeof real.createNotification>[0]
      ) =>
        Effect.gen(function* delayedCreate() {
          createCalls += 1;
          yield* Effect.sleep("150 millis");

          return yield* real.createNotification(input);
        }),
    };

    const [first, second] = await Promise.all([
      firstRuntime.runPromise(
        deliverNoticeOutbox({ limit: 1, now }).pipe(
          Effect.provideService(NoticeOutboxRepository, tracked)
        )
      ),
      secondRuntime.runPromise(
        deliverNoticeOutbox({ limit: 1, now }).pipe(
          Effect.provideService(NoticeOutboxRepository, tracked)
        )
      ),
    ]);

    const job = await seedClient.job.findUniqueOrThrow({
      where: { id: seeded.job.id },
    });

    const notificationCount = await seedClient.notification.count({
      where: { recipientId: user.id },
    });

    const jobCount = await seedClient.job.count({
      where: { subjectType: "notification" },
    });

    expect({
      claimedEvents,
      createCalls,
      created: [...first, ...second].map((row) => row.id),
      job: {
        attempts: job.attempts,
        leaseExpiresAt: job.leaseExpiresAt,
        status: job.status,
      },
      jobCount,
      notificationCount,
    }).toStrictEqual({
      claimedEvents: 1,
      createCalls: 1,
      created: [seeded.notification.slug],
      job: {
        attempts: 0,
        leaseExpiresAt: null,
        status: "pending",
      },
      jobCount: 1,
      notificationCount: 1,
    });
  });

  it("does not let a stale outbox completion reset a completed job to pending", async () => {
    const now = new Date("2026-06-01T12:00:00.000Z");
    const resumedAt = new Date(now.getTime() + leaseMs + 1000);
    const sent: string[] = [];
    const { user } = await seedRecipient(seedClient);

    const seeded = await seedOutboxJob(seedClient, user.id, {
      nextAttemptAt: now,
      slug: "stale-complete",
    });

    const [claimed] = await firstRuntime.runPromise(
      callClaimOutboxEvents({ limit: 1, now })
    );

    expect(claimed).toBeDefined();

    if (claimed === undefined) {
      return;
    }

    await seedClient.job.update({
      data: { leaseExpiresAt: new Date(now.getTime() - 1000) },
      where: { id: seeded.job.id },
    });

    const relayResult = await firstRuntime.runPromise(
      relayDueNotices({ now: resumedAt }).pipe(
        Effect.provide(recordingMailer(sent))
      )
    );

    await firstRuntime.runPromise(callCompleteOutboxEvent(claimed.id));

    const job = await seedClient.job.findUniqueOrThrow({
      where: { id: seeded.job.id },
    });

    const laterResult = await firstRuntime.runPromise(
      relayDueNotices({ now: new Date(resumedAt.getTime() + 86_400_000) }).pipe(
        Effect.provide(recordingMailer(sent))
      )
    );

    expect({
      job: {
        attempts: job.attempts,
        leaseExpiresAt: job.leaseExpiresAt,
        status: job.status,
      },
      laterResult,
      relayResult,
      sent,
    }).toStrictEqual({
      job: {
        attempts: 1,
        leaseExpiresAt: null,
        status: "completed",
      },
      laterResult: { failed: 0, sent: 0 },
      relayResult: { failed: 0, sent: 1 },
      sent: ["student@test.local"],
    });
  });

  it("creates one notification and one job for concurrent identical requests", async () => {
    const input = {
      recipientEmail: "outbox-recipient@test.local",
      relatedId: null,
      relatedType: null,
      template: "admin_company_submission",
      variables: { company: "Acme" },
    };

    const { user } = await seedRecipient(seedClient);

    const gate = Deferred.makeUnsafe<undefined>();
    let ready = 0;

    const concurrentCreate = () =>
      Effect.gen(function* concurrentCreateEffect() {
        ready += 1;

        if (ready === 2) {
          yield* Deferred.succeed(gate, undefined);
        }

        yield* Deferred.await(gate);

        return yield* callCreateNotification({
          ...input,
          userId: String(user.id),
        });
      });

    const [first, second] = await Promise.all([
      firstRuntime.runPromise(concurrentCreate()),
      secondRuntime.runPromise(concurrentCreate()),
    ]);

    const notifications = await seedClient.notification.findMany({
      where: { recipientId: user.id },
    });

    const jobs = await seedClient.job.findMany({
      where: { subjectType: "notification" },
    });

    expect({
      ids: [first.id, second.id],
      jobCount: jobs.length,
      notificationCount: notifications.length,
    }).toStrictEqual({
      ids: [first.id, first.id],
      jobCount: 1,
      notificationCount: 1,
    });
  });

  it("does not let a late failed delivery callback overwrite a completed job", async () => {
    const now = new Date("2026-06-01T12:00:00.000Z");
    const { user } = await seedRecipient(seedClient);

    const seeded = await seedOutboxJob(seedClient, user.id, {
      attempts: 1,
      leaseExpiresAt: new Date(now.getTime() + leaseMs),
      nextAttemptAt: now,
      slug: "late-callback",
      status: "processing",
    });

    const sent = await firstRuntime.runPromise(
      recordNoticeDelivery({
        id: seeded.notification.slug,
        now,
        status: "sent",
      })
    );

    const failed = await firstRuntime.runPromise(
      recordNoticeDelivery({
        error: "late callback",
        id: seeded.notification.slug,
        now: new Date(now.getTime() + 60_000),
        status: "failed",
      })
    );

    const job = await seedClient.job.findUniqueOrThrow({
      where: { id: seeded.job.id },
    });

    expect({
      failed: { status: failed.status },
      job: {
        attempts: job.attempts,
        completedAt: job.completedAt?.toISOString(),
        lastError: job.lastError,
        leaseExpiresAt: job.leaseExpiresAt,
        status: job.status,
      },
      sent: { status: sent.status },
    }).toStrictEqual({
      failed: { status: "sent" },
      job: {
        attempts: 2,
        completedAt: now.toISOString(),
        lastError: null,
        leaseExpiresAt: null,
        status: "completed",
      },
      sent: { status: "sent" },
    });
  });
});
