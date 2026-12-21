import type { Prisma } from "@catalyst-v2/db/generated";
import type { NoticeReadsRepositoryContract } from "@core/modules/notifications/application/ports/notice-reads-repository";
import type { NotificationRow } from "@core/modules/notifications/domain/notification";
import { selectNoticePage } from "@core/modules/notifications/domain/notification";
import { toBigIntId } from "@core/shared/keys";
import { liftRowResult } from "@core/shared/persistence-row";
import type { RowDecodeError } from "@core/shared/persistence-row";
import { withActiveDatabase } from "@core/shared/transaction";
import type { DatabaseClient } from "@core/shared/transaction";
import type { Result } from "effect";
import { Effect } from "effect";

import { jobsByNotification, notificationSelect } from "./notification-queries";
import { notificationRowsOf } from "./notification-row-mappers";
import { asNotificationError } from "./persistence-errors";

type NotificationDatabaseReason = Parameters<typeof asNotificationError>[1];

const dbCall = <A>(reason: NotificationDatabaseReason, run: () => Promise<A>) =>
  Effect.tryPromise({
    catch: (cause) => asNotificationError(cause, reason),
    try: run,
  });

const decode = <A>(
  reason: NotificationDatabaseReason,
  result: Result.Result<A, RowDecodeError>
) => liftRowResult(result, (cause) => asNotificationError(cause, reason));

const notificationWhereFor = (input: {
  unreadOnly?: boolean;
  userId?: string | null;
}) => {
  const where: Prisma.NotificationWhereInput = {};

  if (input.unreadOnly === true) {
    where.isRead = false;
  }

  if (
    input.userId !== null &&
    input.userId !== undefined &&
    input.userId !== ""
  ) {
    where.recipientId = toBigIntId(input.userId) ?? -1n;
  }

  return where;
};

const failedCountImpl = (db: DatabaseClient) =>
  Effect.gen(function* failedCountEffect() {
    const records = yield* dbCall(
      "count_failed_notices",
      async () =>
        await db.notification.findMany({
          select: notificationSelect,
          take: 1000,
        })
    );

    const jobs = yield* dbCall(
      "count_failed_notices",
      async () =>
        await jobsByNotification(
          db,
          records.map((record) => record.id)
        )
    );

    const rows = yield* decode(
      "count_failed_notices",
      notificationRowsOf(records, jobs)
    );

    return rows.filter((row) => row.status === "failed").length;
  });

const listNotificationsImpl = (
  db: DatabaseClient,
  input: {
    limit?: number;
    status?: NotificationRow["status"] | null;
    unreadOnly?: boolean;
    userId?: string | null;
  }
) =>
  Effect.gen(function* listNotificationsEffect() {
    const records = yield* dbCall(
      "read_notices",
      async () =>
        await db.notification.findMany({
          orderBy: { createdAt: "desc" },
          select: notificationSelect,
          take: 1000,
          where: notificationWhereFor(input),
        })
    );

    const jobs = yield* dbCall(
      "read_notices",
      async () =>
        await jobsByNotification(
          db,
          records.map((record) => record.id)
        )
    );

    const rows = yield* decode(
      "read_notices",
      notificationRowsOf(records, jobs)
    );

    return selectNoticePage(rows, input);
  });

const markAllReadImpl = (
  db: DatabaseClient,
  input: { userId: string; now: Date }
) =>
  Effect.tryPromise({
    catch: (cause) => asNotificationError(cause, "mark_notices_read"),
    try: async () => {
      const recipientId = toBigIntId(input.userId);

      if (recipientId === null) {
        return 0;
      }

      const result = await db.notification.updateMany({
        data: { isRead: true, readAt: input.now },
        where: { isRead: false, recipientId },
      });

      return result.count;
    },
  });

const unreadCountImpl = (db: DatabaseClient, input: { userId: string }) =>
  Effect.tryPromise({
    catch: (cause) => asNotificationError(cause, "count_unread_notices"),
    try: async () => {
      const recipientId = toBigIntId(input.userId);

      if (recipientId === null) {
        return 0;
      }

      return await db.notification.count({
        where: { isRead: false, recipientId },
      });
    },
  });

export const createPrismaNoticeReadsRepository = () =>
  ({
    failedCount: withActiveDatabase((db) => failedCountImpl(db)),
    listNotifications: (input) =>
      withActiveDatabase((db) => listNotificationsImpl(db, input)),
    markAllRead: (input) =>
      withActiveDatabase((db) => markAllReadImpl(db, input)),
    unreadCount: (input) =>
      withActiveDatabase((db) => unreadCountImpl(db, input)),
  }) satisfies NoticeReadsRepositoryContract;
