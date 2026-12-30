import type { DatabaseClient } from "@catalyst-v2/db";
import { optionalFilters } from "@prisma/orm-postgres/orm-client";
import type { NoticeReadsRepositoryContract } from "@core/modules/notifications/application/ports/notice-reads-repository";
import type { NotificationRow } from "@core/modules/notifications/domain/notification";
import { selectNoticePage } from "@core/modules/notifications/domain/notification";
import { toBigIntId } from "@core/shared/keys";
import { liftRowResult } from "@core/shared/persistence-row";
import type { RowDecodeError } from "@core/shared/persistence-row";
import { withActiveDatabase } from "@core/shared/transaction";
import type { Result } from "effect";
import { Effect } from "effect";

import {
  jobsByNotification,
  notificationQuery,
  toNotificationRecord,
} from "./notification-queries";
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

const failedCountImpl = (db: DatabaseClient) =>
  Effect.gen(function* failedCountEffect() {
    const records = yield* dbCall(
      "count_failed_notices",
      async () =>
        (await notificationQuery(db).limit(1000).all()).map(
          toNotificationRecord
        )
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
    const unreadOnly = input.unreadOnly === true ? false : undefined;
    const recipientId =
      input.userId !== null &&
      input.userId !== undefined &&
      input.userId !== ""
        ? (toBigIntId(input.userId) ?? -1n)
        : undefined;

    const records = yield* dbCall(
      "read_notices",
      async () =>
        (await notificationQuery(db)
          .orderBy((notification) => notification.createdAt.desc())
          .limit(1000)
          .with(optionalFilters({ isRead: unreadOnly, recipientId }))
          .all()).map(toNotificationRecord)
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

      return await db.orm.public.Notification.where({
        isRead: false,
        recipientId,
      }).updateAndCount({ isRead: true, readAt: input.now });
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

      const result = await db.orm.public.Notification.where({
        isRead: false,
        recipientId,
      }).aggregate((aggregate) => ({ total: aggregate.count() }));

      return result.total;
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
