import type { Database } from "@catalyst-v2/db";
import type { NotificationsRepository } from "@core/modules/notifications/application/ports/notifications-repository";
import type { StudentNotificationRecord } from "@core/modules/notifications/domain/student-notices-types";
import {
  AppError,
  databaseError,
  notFoundError as appNotFoundError,
} from "@core/shared/errors";
import { toBigIntId } from "@core/shared/keys";
import { Effect } from "effect";

type NotificationsRepositoryShape = Parameters<
  typeof NotificationsRepository.of
>[0];

type StudentNoticesRepositoryContract = Pick<
  NotificationsRepositoryShape,
  | "listStudentNotifications"
  | "markStudentNotificationRead"
  | "markStudentNotificationsRead"
  | "resolveNoticeRecordHref"
>;

const failWith = (error: AppError) =>
  new Error(error.message, { cause: error });

const notFoundError = (message: string) => failWith(appNotFoundError(message));

const asDatabaseError = (cause: unknown, fallback: string) => {
  if (cause instanceof Error && cause.cause instanceof AppError) {
    return cause.cause;
  }

  return cause instanceof AppError ? cause : databaseError(fallback);
};

const notificationSelect = {
  body: true,
  createdAt: true,
  id: true,
  isRead: true,
  notificationType: true,
  readAt: true,
  slug: true,
  subjectSlug: true,
  subjectType: true,
  title: true,
} as const;

interface NotificationRecordLike {
  body: string | null;
  createdAt: Date;
  id: bigint;
  isRead: boolean;
  notificationType: string;
  readAt: Date | null;
  slug: string;
  subjectSlug: string | null;
  subjectType: string | null;
  title: string;
}

const toRecord = (row: NotificationRecordLike): StudentNotificationRecord => ({
  body: row.body ?? "",
  createdAt: row.createdAt.toISOString(),
  id: row.slug,
  isRead: row.isRead,
  notificationType: row.notificationType,
  readAt: row.readAt?.toISOString() ?? null,
  subjectSlug: row.subjectSlug,
  subjectType: row.subjectType,
  title: row.title,
});

const listStudentNotificationsImpl = (
  db: Database,
  input: { userId: string }
) =>
  Effect.tryPromise({
    catch: (cause) =>
      asDatabaseError(cause, "Could not read your notifications."),
    try: async () => {
      const userId = toBigIntId(input.userId);

      if (userId === null) {
        return [] satisfies StudentNotificationRecord[];
      }

      const rows = await db.notification.findMany({
        orderBy: [{ createdAt: "desc" }, { id: "desc" }],
        select: notificationSelect,
        take: 500,
        where: { recipientId: userId },
      });

      return rows.map(toRecord);
    },
  });

const findOwnedNotification = async (
  db: Database,
  input: { noticeId: string; userId: bigint }
) => {
  const numericId = toBigIntId(input.noticeId);
  const where =
    numericId === null
      ? { recipientId: input.userId, slug: input.noticeId }
      : {
          OR: [{ id: numericId }, { slug: input.noticeId }],
          recipientId: input.userId,
        };

  return await db.notification.findFirst({
    select: notificationSelect,
    where,
  });
};

const markStudentNotificationReadImpl = (
  db: Database,
  input: { noticeId: string; now: Date; userId: string }
) =>
  Effect.tryPromise({
    catch: (cause) =>
      asDatabaseError(cause, "Could not mark the notification as read."),
    try: async () => {
      const userId = toBigIntId(input.userId);

      if (userId === null) {
        throw notFoundError("Notification not found.");
      }

      const current = await findOwnedNotification(db, {
        noticeId: input.noticeId,
        userId,
      });

      if (current === null) {
        throw notFoundError("Notification not found.");
      }

      if (current.isRead) {
        return {
          changed: false,
          notification: toRecord(current),
        };
      }

      const updated = await db.notification.update({
        data: { isRead: true, readAt: input.now },
        select: notificationSelect,
        where: { id: current.id },
      });

      return {
        changed: true,
        notification: toRecord(updated),
      };
    },
  });

const markStudentNotificationsReadImpl = (
  db: Database,
  input: { noticeIds?: readonly string[]; now: Date; userId: string }
) =>
  Effect.tryPromise({
    catch: (cause) =>
      asDatabaseError(cause, "Could not mark the notifications as read."),
    try: async () => {
      const userId = toBigIntId(input.userId);

      if (userId === null) {
        return 0;
      }

      const noticeIds = input.noticeIds ?? [];
      const slugIds = noticeIds.filter((id) => toBigIntId(id) === null);
      const numericIds = noticeIds.flatMap((id) => {
        const parsed = toBigIntId(id);

        return parsed === null ? [] : [parsed];
      });
      const scope =
        noticeIds.length === 0
          ? {}
          : {
              OR: [
                { slug: { in: slugIds } },
                { id: { in: numericIds } },
              ],
            };
      const result = await db.notification.updateMany({
        data: { isRead: true, readAt: input.now },
        where: { ...scope, isRead: false, recipientId: userId },
      });

      return result.count;
    },
  });

const resolveNoticeRecordHrefImpl = (
  db: Database,
  input: {
    actorId: string;
    subjectSlug: string | null;
    subjectType: string | null;
  }
) =>
  Effect.tryPromise({
    catch: (cause) =>
      asDatabaseError(cause, "Could not check the notification record."),
    try: async () => {
      const actorId = toBigIntId(input.actorId);
      const subjectSlug = input.subjectSlug?.trim() ?? "";
      const subjectType = input.subjectType?.trim().toLowerCase() ?? "";

      if (actorId === null || subjectSlug.length === 0) {
        return null;
      }

      switch (subjectType) {
        case "placement": {
          const placement = await db.placement.findFirst({
            select: { id: true },
            where: { slug: subjectSlug, studentId: actorId },
          });

          return placement === null ? null : "/student/placement";
        }

        case "weekly_report": {
          const report = await db.weeklyReport.findFirst({
            select: { id: true },
            where: { slug: subjectSlug, studentId: actorId },
          });

          return report === null ? null : "/student/war";
        }

        case "external_placement":
        case "external_placement_request": {
          const request = await db.externalPlacementRequest.findFirst({
            select: { id: true },
            where: { slug: subjectSlug, studentId: actorId },
          });

          return request === null ? null : `/student/external/${subjectSlug}`;
        }

        case "company_complaint": {
          const complaint = await db.companyComplaint.findFirst({
            select: { id: true },
            where: { complainantId: actorId, slug: subjectSlug },
          });

          return complaint === null ? null : `/student/concerns/${subjectSlug}`;
        }

        case "account_correction":
        case "account_correction_request": {
          const request = await db.accountCorrectionRequest.findFirst({
            select: { id: true },
            where: {
              OR: [{ requesterId: actorId }, { targetUserId: actorId }],
              slug: subjectSlug,
            },
          });

          return request === null ? null : "/student/requests";
        }

        case "announcement": {
          const announcement = await db.announcement.findFirst({
            select: { id: true },
            where: {
              slug: subjectSlug,
              status: { in: ["published", "archived"] },
            },
          });

          return announcement === null
            ? null
            : `/student/announcements/${subjectSlug}`;
        }

        case "application":
        case "internship_application": {
          const application = await db.application.findFirst({
            select: { id: true },
            where: { slug: subjectSlug, studentId: actorId },
          });

          return application === null
            ? null
            : `/student/applications/${subjectSlug}`;
        }

        case "offer": {
          const offer = await db.offer.findFirst({
            select: { id: true },
            where: {
              application: { studentId: actorId },
              slug: subjectSlug,
            },
          });

          return offer === null ? null : `/student/offers/${subjectSlug}`;
        }

        case "requirement": {
          const requirement = await db.requirement.findFirst({
            select: { id: true },
            where: { slug: subjectSlug, status: "active" },
          });

          if (requirement !== null) {
            return "/student/requirements";
          }

          const submission = await db.documentSubmission.findFirst({
            select: { id: true },
            where: {
              OR: [
                { placement: { studentId: actorId } },
                { studentId: actorId },
              ],
              slug: subjectSlug,
            },
          });

          return submission === null ? null : "/student/requirements";
        }

        case "document_submission": {
          const submission = await db.documentSubmission.findFirst({
            select: { id: true },
            where: {
              OR: [
                { placement: { studentId: actorId } },
                { studentId: actorId },
              ],
              slug: subjectSlug,
            },
          });

          return submission === null ? null : "/student/requirements";
        }

        case "privacy_request": {
          const request = await db.privacyRequest.findFirst({
            select: { id: true },
            where: { requesterId: actorId, slug: subjectSlug },
          });

          return request === null ? null : "/student/data-requests";
        }

        case "placement_request": {
          const request = await db.placementChangeRequest.findFirst({
            select: { id: true },
            where: {
              OR: [
                { placement: { studentId: actorId } },
                { requestedById: actorId },
              ],
              slug: subjectSlug,
            },
          });

          return request === null ? null : "/student/requests";
        }

        case "time_record": {
          const record = await db.timeRecord.findFirst({
            select: { id: true },
            where: { slug: subjectSlug, studentId: actorId },
          });

          return record === null ? null : "/student/time-records";
        }

        default: {
          return null;
        }
      }
    },
  });

export const createPrismaStudentNoticesRepository = (
  db: Database
): StudentNoticesRepositoryContract => ({
  listStudentNotifications: (input) =>
    listStudentNotificationsImpl(db, input),
  markStudentNotificationRead: (input) =>
    markStudentNotificationReadImpl(db, input),
  markStudentNotificationsRead: (input) =>
    markStudentNotificationsReadImpl(db, input),
  resolveNoticeRecordHref: (input) =>
    resolveNoticeRecordHrefImpl(db, input),
});
