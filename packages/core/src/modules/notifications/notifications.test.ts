import type { Database } from "@catalyst-v2/db";
import {
  NoticeOutboxRepository,
  noticeMaxAttempts,
  notificationDatabaseError,
  notificationStatusForJob,
  queueAdminNotice,
} from "@core/modules/notifications/notifications.public";
import type { NoticeOutboxRepositoryContract } from "@core/modules/notifications/notifications.public";
import { DatabaseService } from "@core/shared/database";
import { TransactionService } from "@core/shared/transaction";
import { Effect, Schema } from "effect";
import { describe, expect, it } from "vite-plus/test";

const fakeDatabase = Schema.decodeUnknownSync(
  Schema.declare<Database>(
    (value): value is Database => typeof value === "object" && value !== null
  )
)({});

const activeTransaction = TransactionService.of({
  active: true,
  db: fakeDatabase,
});

const databaseService = DatabaseService.of({ db: fakeDatabase });

const noticeInput = {
  availableAt: new Date("2026-06-01T00:00:00.000Z"),
  recipient: {
    email: "ada-admin@test.local",
    userId: "7",
  },
  relatedId: null,
  relatedType: null,
  template: "admin_company_submission",
  variables: { company: "Acme" },
} satisfies Parameters<typeof queueAdminNotice>[0];

const runQueue = (port: NoticeOutboxRepositoryContract) =>
  queueAdminNotice(noticeInput).pipe(
    Effect.provideService(NoticeOutboxRepository, port),
    Effect.provideService(TransactionService, activeTransaction),
    Effect.provideService(DatabaseService, databaseService)
  );

const unusedOutbox = {
  claimOutboxEvents: () => Effect.die("unexpected outbox claim"),
  completeOutboxEvent: () => Effect.die("unexpected outbox completion"),
  createNotification: () => Effect.die("unexpected notice creation"),
  enqueueTransactionalEmail: () => Effect.die("unexpected transactional email"),
  recordDelivery: () => Effect.die("unexpected delivery record"),
  retryNotification: () => Effect.die("unexpected notice retry"),
} satisfies Omit<NoticeOutboxRepositoryContract, "enqueueNotice">;

describe("Notifications use case with a fake port", () => {
  it("queues an admin notice without a database", async () => {
    const calls: Parameters<
      NoticeOutboxRepositoryContract["enqueueNotice"]
    >[0][] = [];

    const port = {
      ...unusedOutbox,
      enqueueNotice: (
        input: Parameters<NoticeOutboxRepositoryContract["enqueueNotice"]>[0]
      ) =>
        Effect.sync(() => {
          calls.push(input);

          return { id: "job-1" };
        }),
    } satisfies NoticeOutboxRepositoryContract;

    const result = await Effect.runPromise(runQueue(port));

    expect(result).toStrictEqual({ id: "job-1" });
    expect(calls).toStrictEqual([
      {
        availableAt: new Date("2026-06-01T00:00:00.000Z"),
        payload: {
          recipientEmail: "ada-admin@test.local",
          recipientUserId: "7",
          relatedId: null,
          relatedType: null,
          template: "admin_company_submission",
          variables: { company: "Acme" },
        },
      },
    ]);
  });

  it("propagates a fake port failure", async () => {
    const failure = notificationDatabaseError("queue_notice");

    const port = {
      ...unusedOutbox,
      enqueueNotice: () => Effect.fail(failure),
    } satisfies NoticeOutboxRepositoryContract;

    const result = await Effect.runPromise(
      runQueue(port).pipe(
        Effect.match({
          onFailure: (error) => ({
            reason: error.reason,
            tag: error._tag,
            transient: error.transient,
          }),
          onSuccess: () => null,
        })
      )
    );

    expect(result).toStrictEqual({
      reason: "queue_notice",
      tag: "NotificationDatabaseError",
      transient: true,
    });
  });
});

describe("notice delivery status mapping", () => {
  it("maps an exhausted or failed job to the failed notification status", () => {
    expect({
      cap: noticeMaxAttempts,
      completed: notificationStatusForJob("completed"),
      failed: notificationStatusForJob("failed"),
      leased: notificationStatusForJob("processing"),
      queued: notificationStatusForJob("pending"),
      retry: notificationStatusForJob("retry"),
    }).toStrictEqual({
      cap: 5,
      completed: "sent",
      failed: "failed",
      leased: "queued",
      queued: "queued",
      retry: "queued",
    });
  });
});
