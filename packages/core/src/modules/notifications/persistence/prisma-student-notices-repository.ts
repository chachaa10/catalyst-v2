import { notificationNotFoundError } from "@core/modules/notifications/application/notification-errors";
import type { StudentNoticesRepositoryContract } from "@core/modules/notifications/application/ports/student-notices-repository";
import {
  normalizeNoticeSubjectType,
  studentNoticeRecordPath,
} from "@core/modules/notifications/domain/student-notices-types";
import type { StudentNotificationRecord } from "@core/modules/notifications/domain/student-notices-types";
import { toBigIntId } from "@core/shared/keys";
import { liftRowResult } from "@core/shared/persistence-row";
import type { RowDecodeError } from "@core/shared/persistence-row";
import { withActiveDatabase } from "@core/shared/transaction";
import type { DatabaseClient } from "@core/shared/transaction";
import type { Result } from "effect";
import { Effect } from "effect";

import { asNotificationError } from "./persistence-errors";
import {
  studentNotificationRecordOf,
  studentNotificationRecordsOf,
} from "./student-notice-row-mappers";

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
  Effect.gen(function* listStudentNotificationsEffect() {
    const userId = toBigIntId(input.userId);

    if (userId === null) {
      return [] satisfies StudentNotificationRecord[];
    }

    const rows = yield* dbCall(
      "read_notifications",
      async () =>
        await db.notification.findMany({
          orderBy: [{ createdAt: "desc" }, { id: "desc" }],
          select: notificationSelect,
          where: { recipientId: userId },
        })
    );

    return yield* decode(
      "read_notifications",
      studentNotificationRecordsOf(rows)
    );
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
  Effect.gen(function* markStudentNotificationReadEffect() {
    const userId = toBigIntId(input.userId);

    if (userId === null) {
      return yield* notificationNotFoundError("notification");
    }

    const current = yield* Effect.tryPromise({
      catch: (cause) => asNotificationError(cause, "mark_notification_read"),
      try: async () =>
        await findOwnedNotification(db, {
          noticeId: input.noticeId,
          userId,
        }),
    });

    if (current === null) {
      return yield* notificationNotFoundError("notification");
    }

    if (current.isRead) {
      const notification = yield* decode(
        "mark_notification_read",
        studentNotificationRecordOf(current)
      );

      return { changed: false, notification };
    }

    const updated = yield* Effect.tryPromise({
      catch: (cause) => asNotificationError(cause, "mark_notification_read"),
      try: async () =>
        await db.notification.update({
          data: { isRead: true, readAt: input.now },
          select: notificationSelect,
          where: { id: current.id },
        }),
    });

    const notification = yield* decode(
      "mark_notification_read",
      studentNotificationRecordOf(updated)
    );

    return { changed: true, notification };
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

type NoticeRecordChecker = (input: {
  actorId: bigint;
  db: DatabaseClient;
  subjectSlug: string;
}) => Promise<boolean>;

const noticeRecordExistsByType = {
  placement: async ({ actorId, db, subjectSlug }) =>
    (await db.placement.findFirst({
      select: { id: true },
      where: { slug: subjectSlug, studentId: actorId },
    })) !== null,
  weekly_report: async ({ actorId, db, subjectSlug }) =>
    (await db.weeklyReport.findFirst({
      select: { id: true },
      where: { slug: subjectSlug, studentId: actorId },
    })) !== null,
  external_placement: async ({ actorId, db, subjectSlug }) =>
    (await db.externalPlacementRequest.findFirst({
      select: { id: true },
      where: { slug: subjectSlug, studentId: actorId },
    })) !== null,
  external_placement_request: async ({ actorId, db, subjectSlug }) =>
    (await db.externalPlacementRequest.findFirst({
      select: { id: true },
      where: { slug: subjectSlug, studentId: actorId },
    })) !== null,
  company_complaint: async ({ actorId, db, subjectSlug }) =>
    (await db.companyComplaint.findFirst({
      select: { id: true },
      where: { complainantId: actorId, slug: subjectSlug },
    })) !== null,
  account_correction: async ({ actorId, db, subjectSlug }) =>
    (await db.accountCorrectionRequest.findFirst({
      select: { id: true },
      where: {
        OR: [{ requesterId: actorId }, { targetUserId: actorId }],
        slug: subjectSlug,
      },
    })) !== null,
  account_correction_request: async ({ actorId, db, subjectSlug }) =>
    (await db.accountCorrectionRequest.findFirst({
      select: { id: true },
      where: {
        OR: [{ requesterId: actorId }, { targetUserId: actorId }],
        slug: subjectSlug,
      },
    })) !== null,
  announcement: async ({ actorId, db, subjectSlug }) =>
    (await db.announcement.findFirst({
      select: { id: true },
      where: {
        slug: subjectSlug,
        OR: [
          { audienceResolved: false },
          { announcementReceipts: { some: { userId: actorId } } },
        ],
        status: { in: ["published", "archived"] },
      },
    })) !== null,
  application: async ({ actorId, db, subjectSlug }) =>
    (await db.application.findFirst({
      select: { id: true },
      where: { slug: subjectSlug, studentId: actorId },
    })) !== null,
  internship_application: async ({ actorId, db, subjectSlug }) =>
    (await db.application.findFirst({
      select: { id: true },
      where: { slug: subjectSlug, studentId: actorId },
    })) !== null,
  offer: async ({ actorId, db, subjectSlug }) =>
    (await db.offer.findFirst({
      select: { id: true },
      where: {
        application: { studentId: actorId },
        slug: subjectSlug,
      },
    })) !== null,
  requirement: async ({ actorId, db, subjectSlug }) => {
    const requirement = await db.requirement.findFirst({
      select: { id: true },
      where: { slug: subjectSlug, status: "active" },
    });

    if (requirement !== null) {
      return true;
    }

    const submission = await db.documentSubmission.findFirst({
      select: { id: true },
      where: {
        OR: [{ placement: { studentId: actorId } }, { studentId: actorId }],
        slug: subjectSlug,
      },
    });

    return submission !== null;
  },
  document_submission: async ({ actorId, db, subjectSlug }) =>
    (await db.documentSubmission.findFirst({
      select: { id: true },
      where: {
        OR: [{ placement: { studentId: actorId } }, { studentId: actorId }],
        slug: subjectSlug,
      },
    })) !== null,
  privacy_request: async ({ actorId, db, subjectSlug }) =>
    (await db.privacyRequest.findFirst({
      select: { id: true },
      where: { requesterId: actorId, slug: subjectSlug },
    })) !== null,
  placement_request: async ({ actorId, db, subjectSlug }) =>
    (await db.placementChangeRequest.findFirst({
      select: { id: true },
      where: {
        OR: [{ placement: { studentId: actorId } }, { requestedById: actorId }],
        slug: subjectSlug,
      },
    })) !== null,
  time_record: async ({ actorId, db, subjectSlug }) =>
    (await db.timeRecord.findFirst({
      select: { id: true },
      where: { slug: subjectSlug, studentId: actorId },
    })) !== null,
} satisfies Record<string, NoticeRecordChecker>;

const noticeRecordCheckers = new Map<string, NoticeRecordChecker>(
  Object.entries(noticeRecordExistsByType)
);

const noticeRecordExists = async (
  db: DatabaseClient,
  actorId: bigint,
  subjectType: string,
  subjectSlug: string
) => {
  const check = noticeRecordCheckers.get(subjectType);

  if (check === undefined) {
    return false;
  }

  return await check({ actorId, db, subjectSlug });
};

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

      const exists = await noticeRecordExists(
        db,
        actorId,
        subjectType,
        subjectSlug
      );

      if (!exists) {
        return null;
      }

      return studentNoticeRecordPath(input.subjectType, subjectSlug);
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
