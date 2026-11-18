import { Context } from "effect";
import type { Effect } from "effect";

import type { AppError } from "../../../../shared/errors";
import type {
  NotificationRow,
  NotificationStatus,
  NoticeOutboxPayload,
} from "../../domain/notification";

export interface NoticeOutboxEvent {
  id: string;
  payload: NoticeOutboxPayload;
}

export interface PendingNotification {
  recipientEmail: string;
  relatedId: string | null;
  relatedType: string | null;
  template: string;
  userId: string;
  variables: Record<string, string>;
}

/**
 * The notifications module owns this data access.
 * A use case calls the port. The persistence layer implements it.
 */
export interface NotificationsRepositoryShape {
  readonly claimOutboxEvents: (input: {
    limit: number;
    now: Date;
  }) => Effect.Effect<NoticeOutboxEvent[], AppError>;
  readonly completeOutboxEvent: (id: string) => Effect.Effect<void, AppError>;
  readonly createNotification: (
    input: PendingNotification
  ) => Effect.Effect<NotificationRow, AppError>;
  readonly enqueueNotice: (input: {
    availableAt: Date;
    payload: NoticeOutboxPayload;
  }) => Effect.Effect<{ id: string }, AppError>;
  readonly failedCount: () => Effect.Effect<number, AppError>;
  readonly listNotifications: (input: {
    limit?: number;
    status?: NotificationStatus | null;
    unreadOnly?: boolean;
    userId?: string | null;
  }) => Effect.Effect<NotificationRow[], AppError>;
  readonly markAllRead: (input: {
    userId: string;
    now: Date;
  }) => Effect.Effect<number, AppError>;
  readonly recordDelivery: (input: {
    error?: string | null;
    id: string;
    now: Date;
    status: Extract<NotificationStatus, "failed" | "sent">;
  }) => Effect.Effect<NotificationRow, AppError>;
  readonly retryNotification: (input: {
    actorId: string;
    actorRole: string;
    id: string;
    now: Date;
  }) => Effect.Effect<NotificationRow, AppError>;
  readonly unreadCount: (input: {
    userId: string;
  }) => Effect.Effect<number, AppError>;
}

export class NotificationsRepository extends Context.Service<
  NotificationsRepository,
  NotificationsRepositoryShape
>()("catalyst-v2/notifications/NotificationsRepository") {}
