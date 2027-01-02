import type { DatabaseClient } from "@catalyst-v2/db";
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
  failedNotificationCount,
  findNotification,
  notificationPage,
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
  dbCall("count_failed_notices", async () => await failedNotificationCount(db));

const readNotificationRecipientImpl = (db: DatabaseClient, id: string) =>
  dbCall("read_notices", async () => {
    const notification = await findNotification(db, id);

    return notification?.recipient.email ?? null;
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
    const recipientId =
      input.userId !== null && input.userId !== undefined && input.userId !== ""
        ? (toBigIntId(input.userId) ?? -1n)
        : undefined;

    const requestedLimit = input.limit ?? 50;
    const boundedLimit = Math.min(Math.max(requestedLimit, 1), 200);

    const pageLimit = Number.isFinite(boundedLimit)
      ? Math.trunc(boundedLimit)
      : 0;

    if (pageLimit <= 0) {
      return [];
    }

    const page = yield* dbCall(
      "read_notices",
      async () =>
        await notificationPage(db, {
          limit: pageLimit,
          recipientId,
          status: input.status,
          unreadOnly: input.unreadOnly,
        })
    );

    const rows = yield* decode(
      "read_notices",
      notificationRowsOf(page.records, page.jobs)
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
    readNotificationRecipient: (input) =>
      withActiveDatabase((db) => readNotificationRecipientImpl(db, input.id)),
    unreadCount: (input) =>
      withActiveDatabase((db) => unreadCountImpl(db, input)),
  }) satisfies NoticeReadsRepositoryContract;
