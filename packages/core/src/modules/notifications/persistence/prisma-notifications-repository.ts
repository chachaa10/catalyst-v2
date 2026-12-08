import type { Database } from "@catalyst-v2/db";
import type { Prisma } from "@catalyst-v2/db/generated";
import { appendAuditRow } from "@core/modules/audit/audit.public";
import type {
  NoticeOutboxEvent,
  NotificationsRepository as NotificationsRepositoryService,
  PendingNotification,
} from "@core/modules/notifications/application/ports/notifications-repository";
import type {
  NotificationRow,
  NotificationStatus,
  NoticeOutboxPayload,
} from "@core/modules/notifications/domain/notification";
import {
  notificationOutboxType,
  notificationStatuses,
  renderNoticeBody,
  renderNoticeSubject,
} from "@core/modules/notifications/domain/notification";
import {
  AppError,
  conflictError,
  databaseError,
  notFoundError,
  validationError,
} from "@core/shared/errors";
import { DateTime, Effect, Predicate } from "effect";

type NotificationsRepositoryContract = Parameters<
  typeof NotificationsRepositoryService.of
>[0];

interface NotificationRecord {
  attempts: number;
  createdAt: Date;
  error: string | null;
  id: string;
  payload: Prisma.JsonValue;
  readAt: Date | null;
  recipientEmail: string;
  relatedId: string | null;
  relatedType: string | null;
  sentAt: Date | null;
  status: string;
  template: string;
  userId: string;
}

const toIso = (value: Date | null) => (value ? value.toISOString() : null);

type JsonInput = Prisma.JsonValue | undefined;

const asRecord: (value: JsonInput) => Prisma.JsonObject = (value) =>
  Predicate.isObject(value) ? value : {};

const readString = (value: JsonInput) =>
  Predicate.isString(value) ? value : "";

const readNullableString = (value: JsonInput) =>
  Predicate.isString(value) ? value : null;

const variablesOf = (payload: JsonInput) => {
  const variables = asRecord(asRecord(payload)["variables"]);
  const result: Record<string, string> = {};

  for (const [key, value] of Object.entries(variables)) {
    if (Predicate.isString(value)) {
      result[key] = value;
    }
  }

  return result;
};

const isNotificationStatus = (value: string): value is NotificationStatus =>
  notificationStatuses.some((status) => status === value);

const requireNotificationStatus = (value: string) => {
  if (!isNotificationStatus(value)) {
    throw validationError("The notice holds an unknown status.");
  }

  return value;
};

const toRow = (row: NotificationRecord) =>
  ({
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
    status: requireNotificationStatus(row.status),
    subject: renderNoticeSubject(row.template, variablesOf(row.payload)),
    template: row.template,
    userId: row.userId,
  }) satisfies NotificationRow;

const parsePayload = (value: Prisma.JsonValue) => {
  const record = asRecord(value);

  return {
    recipientEmail: readString(record["recipientEmail"]),
    recipientUserId: readString(record["recipientUserId"]),
    relatedId: readNullableString(record["relatedId"]),
    relatedType: readNullableString(record["relatedType"]),
    template: readString(record["template"]),
    variables: variablesOf(value),
  } satisfies NoticeOutboxPayload;
};

const notificationWhere = (input: {
  readonly status?: NotificationStatus | null;
  readonly unreadOnly?: boolean;
  readonly userId?: string | null;
}) => {
  const where: Prisma.NotificationWhereInput = {};

  if (input.unreadOnly === true) {
    where.readAt = null;
  }

  if (input.status !== null && input.status !== undefined) {
    where.status = input.status;
  }

  if (
    input.userId !== null &&
    input.userId !== undefined &&
    input.userId !== ""
  ) {
    where.userId = input.userId;
  }

  return where;
};

export const createPrismaNotificationsRepository = (db: Database) => {
  const repository: NotificationsRepositoryContract = {
    claimOutboxEvents: (input: { limit: number; now: Date }) =>
      Effect.tryPromise({
        catch: () => databaseError("Could not read the notice queue."),
        try: async () =>
          await db.$transaction(async (tx) => {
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
        try: async () =>
          await db.outboxEvent.update({
            data: {
              attempts: { increment: 1 },
              processedAt: DateTime.toDateUtc(DateTime.nowUnsafe()),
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

    enqueueNotice: (input: {
      availableAt: Date;
      payload: NoticeOutboxPayload;
    }) =>
      Effect.tryPromise({
        catch: () => databaseError("Could not queue the notice."),
        try: async () =>
          await db.outboxEvent.create({
            data: {
              availableAt: input.availableAt,
              payload: { ...input.payload },
              type: notificationOutboxType,
            },
            select: { id: true },
          }),
      }),

    failedCount: Effect.tryPromise({
      catch: () => databaseError("Could not count the failed notices."),
      try: async () =>
        await db.notification.count({ where: { status: "failed" } }),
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
            where: notificationWhere(input),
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
        try: async () =>
          await db.$transaction(async (tx) => {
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
        try: async () =>
          await db.notification.count({
            where: { readAt: null, userId: input.userId },
          }),
      }),
  };

  return repository;
};
