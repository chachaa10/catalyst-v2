import type { Database } from "@catalyst-v2/db";
import { Effect } from "effect";

import {
  AppError,
  conflictError,
  databaseError,
  notFoundError,
} from "../../../shared/errors";
import { appendAuditRow } from "../../audit/audit.public";
import type {
  NoticeOutboxEvent,
  NotificationsRepositoryShape,
  PendingNotification,
} from "../application/ports/notifications-repository";
import type {
  NotificationRow,
  NoticeOutboxPayload,
} from "../domain/notification";
import {
  notificationOutboxType,
  renderNoticeBody,
  renderNoticeSubject,
} from "../domain/notification";

interface NotificationRecord {
  attempts: number;
  createdAt: Date;
  error: string | null;
  id: string;
  payload: unknown;
  readAt: Date | null;
  recipientEmail: string;
  relatedId: string | null;
  relatedType: string | null;
  sentAt: Date | null;
  status: string;
  template: string;
  userId: string;
}

const toIso = (value: Date | null): string | null =>
  value ? value.toISOString() : null;

const variablesOf = (payload: unknown): Record<string, string> => {
  const record =
    typeof payload === "object" && payload !== null
      ? (payload as { variables?: unknown })
      : {};
  return typeof record.variables === "object" && record.variables !== null
    ? (record.variables as Record<string, string>)
    : {};
};

const toRow = (row: NotificationRecord): NotificationRow => ({
  attempts: row.attempts,
  body: renderNoticeBody(row.template, variablesOf(row.payload)),
  createdAt: row.createdAt.toISOString(),
  error: row.error,
  id: row.id,
  readAt: toIso(row.readAt),
  recipientEmail: row.recipientEmail,
  relatedId: row.relatedId,
  relatedType: row.relatedType,
  sentAt: toIso(row.sentAt),
  status: row.status as NotificationRow["status"],
  subject: renderNoticeSubject(row.template, variablesOf(row.payload)),
  template: row.template,
  userId: row.userId,
});

const parsePayload = (value: unknown): NoticeOutboxPayload => {
  const record =
    typeof value === "object" && value !== null
      ? (value as Partial<NoticeOutboxPayload>)
      : {};
  return {
    recipientEmail: record.recipientEmail ?? "",
    recipientUserId: record.recipientUserId ?? "",
    relatedId: record.relatedId ?? null,
    relatedType: record.relatedType ?? null,
    template: record.template ?? "",
    variables: record.variables ?? {},
  };
};

export const createPrismaNotificationsRepository = (
  db: Database
): NotificationsRepositoryShape => ({
  claimOutboxEvents: (input: { limit: number; now: Date }) =>
    Effect.tryPromise({
      catch: () => databaseError("Could not read the notice queue."),
      try: () =>
        db.$transaction(async (tx) => {
          const events = await tx.outboxEvent.findMany({
            orderBy: { createdAt: "asc" },
            select: { id: true, payload: true },
            take: input.limit,
            where: {
              availableAt: { lte: input.now },
              status: "pending",
              type: notificationOutboxType,
            },
          });
          if (events.length === 0) {
            return [] satisfies NoticeOutboxEvent[];
          }
          await tx.outboxEvent.updateMany({
            data: { status: "processing" },
            where: { id: { in: events.map((event) => event.id) } },
          });
          return events.map((event) => ({
            id: event.id,
            payload: parsePayload(event.payload),
          }));
        }),
    }),

  completeOutboxEvent: (id: string) =>
    Effect.tryPromise({
      catch: () => databaseError("Could not close the notice event."),
      try: () =>
        db.outboxEvent.update({
          data: {
            attempts: { increment: 1 },
            processedAt: new Date(),
            status: "done",
          },
          where: { id },
        }),
    }).pipe(Effect.asVoid),

  createNotification: (input: PendingNotification) =>
    Effect.tryPromise({
      catch: () => databaseError("Could not create the notice."),
      try: async () => {
        const row = await db.notification.create({
          data: {
            payload: { variables: input.variables },
            recipientEmail: input.recipientEmail,
            relatedId: input.relatedId,
            relatedType: input.relatedType,
            status: "queued",
            template: input.template,
            userId: input.userId,
          },
        });
        return toRow(row);
      },
    }),

  enqueueNotice: (input: { availableAt: Date; payload: NoticeOutboxPayload }) =>
    Effect.tryPromise({
      catch: () => databaseError("Could not queue the notice."),
      try: () =>
        db.outboxEvent.create({
          data: {
            availableAt: input.availableAt,
            payload: { ...input.payload },
            type: notificationOutboxType,
          },
          select: { id: true },
        }),
    }),

  failedCount: () =>
    Effect.tryPromise({
      catch: () => databaseError("Could not count the failed notices."),
      try: () => db.notification.count({ where: { status: "failed" } }),
    }),

  listNotifications: (input: {
    limit?: number;
    status?: NotificationRow["status"] | null;
    unreadOnly?: boolean;
    userId?: string | null;
  }) =>
    Effect.tryPromise({
      catch: () => databaseError("Could not read the notices."),
      try: async () => {
        const rows = await db.notification.findMany({
          orderBy: { createdAt: "desc" },
          take: Math.min(Math.max(input.limit ?? 50, 1), 200),
          where: {
            ...(input.status ? { status: input.status } : {}),
            ...(input.unreadOnly ? { readAt: null } : {}),
            ...(input.userId ? { userId: input.userId } : {}),
          },
        });
        return rows.map(toRow);
      },
    }),

  markAllRead: (input: { userId: string; now: Date }) =>
    Effect.tryPromise({
      catch: () => databaseError("Could not mark the notices as read."),
      try: async () => {
        const result = await db.notification.updateMany({
          data: { readAt: input.now },
          where: { readAt: null, userId: input.userId },
        });
        return result.count;
      },
    }),

  recordDelivery: (input: {
    error?: string | null;
    id: string;
    now: Date;
    status: "failed" | "sent";
  }) =>
    Effect.tryPromise({
      catch: () => databaseError("Could not record the notice delivery."),
      try: async () => {
        const row = await db.notification.update({
          data: {
            attempts: { increment: 1 },
            error:
              input.status === "failed" ? (input.error ?? "unknown") : null,
            sentAt: input.status === "sent" ? input.now : null,
            status: input.status,
          },
          where: { id: input.id },
        });
        return toRow(row);
      },
    }),

  retryNotification: (input: {
    actorId: string;
    actorRole: string;
    id: string;
    now: Date;
  }) =>
    Effect.tryPromise({
      catch: (cause) =>
        cause instanceof AppError
          ? cause
          : databaseError("Could not resend the notice."),
      try: () =>
        db.$transaction(async (tx) => {
          const current = await tx.notification.findUnique({
            where: { id: input.id },
          });
          if (!current) {
            throw notFoundError("Notice not found.");
          }
          if (current.status !== "failed") {
            throw conflictError("Only a failed notice sends again.");
          }
          const row = await tx.notification.create({
            data: {
              payload: current.payload ?? {},
              recipientEmail: current.recipientEmail,
              relatedId: current.relatedId,
              relatedType: current.relatedType,
              status: "queued",
              template: current.template,
              userId: current.userId,
            },
          });
          await appendAuditRow(tx, {
            action: "notice.resend",
            actorId: input.actorId,
            actorRole: input.actorRole,
            metadata: { noticeId: row.id, previousNoticeId: current.id },
            outcome: "done",
            targetId: current.userId,
            targetType: "user",
          });
          return toRow(row);
        }),
    }),

  unreadCount: (input: { userId: string }) =>
    Effect.tryPromise({
      catch: () => databaseError("Could not count the unread notices."),
      try: () =>
        db.notification.count({
          where: { readAt: null, userId: input.userId },
        }),
    }),
});
