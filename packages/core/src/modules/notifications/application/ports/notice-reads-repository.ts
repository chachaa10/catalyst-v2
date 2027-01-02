import type {
  NotificationRow,
  NotificationStatus,
} from "@core/modules/notifications/domain/notification";
import { Context } from "effect";

import type { RepositoryEffect } from "./repository-effect";

export interface NoticeReadsRepositoryContract {
  readonly failedCount: RepositoryEffect<number>;
  readonly listNotifications: (input: {
    limit?: number;
    status?: NotificationStatus | null;
    unreadOnly?: boolean;
    userId?: string | null;
  }) => RepositoryEffect<NotificationRow[]>;
  readonly markAllRead: (input: {
    userId: string;
    now: Date;
  }) => RepositoryEffect<number>;
  readonly readNotificationRecipient: (input: {
    id: string;
  }) => RepositoryEffect<string | null>;
  readonly unreadCount: (input: { userId: string }) => RepositoryEffect<number>;
}

export class NoticeReadsRepository extends Context.Service<
  NoticeReadsRepository,
  NoticeReadsRepositoryContract
>()("catalyst-v2/notifications/NoticeReadsRepository") {}
