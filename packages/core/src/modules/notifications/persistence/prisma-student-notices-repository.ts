import { notificationNotFoundError } from "@core/modules/notifications/application/notification-errors";
import type { StudentNoticesRepositoryContract } from "@core/modules/notifications/application/ports/student-notices-repository";
import {
  normalizeNoticeSubjectType,
  studentNoticeRecordPath,
} from "@core/modules/notifications/domain/student-notices-types";
import type { StudentNotificationRecord } from "@core/modules/notifications/domain/student-notices-types";
import { toBigIntId } from "@core/shared/keys";
import { withActiveDatabase } from "@core/shared/transaction";
import type { DatabaseClient } from "@core/shared/transaction";
import { Effect } from "effect";

import { asNotificationError } from "./persistence-errors";
import {
  studentNotificationRecordOf,
  studentNotificationRecordsOf,
} from "./student-notice-row-mappers";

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

const listStudentNotificationsImpl = (
  db: DatabaseClient,
  input: { userId: string }
) =>
  Effect.tryPromise({
    catch: (cause) => asNotificationError(cause, "read_notifications"),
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

      return studentNotificationRecordsOf(rows);
    },
  });

const findOwnedNotification = async (
  db: DatabaseClient,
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
  db: DatabaseClient,
  input: { noticeId: string; now: Date; userId: string }
) =>
  Effect.tryPromise({
    catch: (cause) => asNotificationError(cause, "mark_notification_read"),
    try: async () => {
      const userId = toBigIntId(input.userId);

      if (userId === null) {
        throw notificationNotFoundError("notification");
      }

      const current = await findOwnedNotification(db, {
        noticeId: input.noticeId,
        userId,
      });

      if (current === null) {
        throw notificationNotFoundError("notification");
      }

      if (current.isRead) {
        return {
          changed: false,
          notification: studentNotificationRecordOf(current),
        };
      }

      const updated = await db.notification.update({
        data: { isRead: true, readAt: input.now },
        select: notificationSelect,
        where: { id: current.id },
      });

      return {
        changed: true,
        notification: studentNotificationRecordOf(updated),
      };
    },
  });

const markStudentNotificationsReadImpl = (
  db: DatabaseClient,
  input: { noticeIds?: readonly string[]; now: Date; userId: string }
) =>
  Effect.tryPromise({
    catch: (cause) => asNotificationError(cause, "mark_notifications_read"),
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
              OR: [{ slug: { in: slugIds } }, { id: { in: numericIds } }],
            };

      const result = await db.notification.updateMany({
        data: { isRead: true, readAt: input.now },
        where: { ...scope, isRead: false, recipientId: userId },
      });

      return result.count;
    },
  });

const resolveNoticeRecordHrefImpl = (
  db: DatabaseClient,
  input: {
    actorId: string;
    subjectSlug: string | null;
    subjectType: string | null;
  }
) =>
  Effect.tryPromise({
    catch: (cause) => asNotificationError(cause, "check_notification_record"),
    try: async () => {
      const actorId = toBigIntId(input.actorId);
      const subjectSlug = input.subjectSlug?.trim() ?? "";
      const subjectType = normalizeNoticeSubjectType(input.subjectType);

      if (actorId === null || subjectSlug.length === 0) {
        return null;
      }

      const recordPath = () =>
        studentNoticeRecordPath(input.subjectType, subjectSlug);

      switch (subjectType) {
        case "placement": {
          const placement = await db.placement.findFirst({
            select: { id: true },
            where: { slug: subjectSlug, studentId: actorId },
          });

          return placement === null ? null : recordPath();
        }

        case "weekly_report": {
          const report = await db.weeklyReport.findFirst({
            select: { id: true },
            where: { slug: subjectSlug, studentId: actorId },
          });

          return report === null ? null : recordPath();
        }

        case "external_placement":
        case "external_placement_request": {
          const request = await db.externalPlacementRequest.findFirst({
            select: { id: true },
            where: { slug: subjectSlug, studentId: actorId },
          });

          return request === null ? null : recordPath();
        }

        case "company_complaint": {
          const complaint = await db.companyComplaint.findFirst({
            select: { id: true },
            where: { complainantId: actorId, slug: subjectSlug },
          });

          return complaint === null ? null : recordPath();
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

          return request === null ? null : recordPath();
        }

        case "announcement": {
          const announcement = await db.announcement.findFirst({
            select: { id: true },
            where: {
              slug: subjectSlug,
              status: { in: ["published", "archived"] },
            },
          });

          return announcement === null ? null : recordPath();
        }

        case "application":
        case "internship_application": {
          const application = await db.application.findFirst({
            select: { id: true },
            where: { slug: subjectSlug, studentId: actorId },
          });

          return application === null ? null : recordPath();
        }

        case "offer": {
          const offer = await db.offer.findFirst({
            select: { id: true },
            where: {
              application: { studentId: actorId },
              slug: subjectSlug,
            },
          });

          return offer === null ? null : recordPath();
        }

        case "requirement": {
          const requirement = await db.requirement.findFirst({
            select: { id: true },
            where: { slug: subjectSlug, status: "active" },
          });

          if (requirement !== null) {
            return recordPath();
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

          return submission === null ? null : recordPath();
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

          return submission === null ? null : recordPath();
        }

        case "privacy_request": {
          const request = await db.privacyRequest.findFirst({
            select: { id: true },
            where: { requesterId: actorId, slug: subjectSlug },
          });

          return request === null ? null : recordPath();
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

          return request === null ? null : recordPath();
        }

        case "time_record": {
          const record = await db.timeRecord.findFirst({
            select: { id: true },
            where: { slug: subjectSlug, studentId: actorId },
          });

          return record === null ? null : recordPath();
        }

        default: {
          return null;
        }
      }
    },
  });

export const createPrismaStudentNoticesRepository = () =>
  ({
    listStudentNotifications: (input) =>
      withActiveDatabase((db) => listStudentNotificationsImpl(db, input)),
    markStudentNotificationRead: (input) =>
      withActiveDatabase((db) => markStudentNotificationReadImpl(db, input)),
    markStudentNotificationsRead: (input) =>
      withActiveDatabase((db) => markStudentNotificationsReadImpl(db, input)),
    resolveNoticeRecordHref: (input) =>
      withActiveDatabase((db) => resolveNoticeRecordHrefImpl(db, input)),
  }) satisfies StudentNoticesRepositoryContract;
