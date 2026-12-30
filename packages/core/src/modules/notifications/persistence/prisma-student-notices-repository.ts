import { or } from "@catalyst-v2/db";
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

const notificationSelect = [
  "body",
  "createdAt",
  "id",
  "isRead",
  "notificationType",
  "readAt",
  "slug",
  "subjectSlug",
  "subjectType",
  "title",
] as const;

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
        await db.orm.public.Notification.select(...notificationSelect)
          .where({ recipientId: userId })
          .orderBy([
            (notification) => notification.createdAt.desc(),
            (notification) => notification.id.desc(),
          ])
          .all()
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

  const query = db.orm.public.Notification.select(...notificationSelect).where({
    recipientId: input.userId,
  });

  return numericId === null
    ? await query.where({ slug: input.noticeId }).first()
    : await query
        .where((notification) =>
          or(
            notification.id.eq(numericId),
            notification.slug.eq(input.noticeId)
          )
        )
        .first();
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
        await db.orm.public.Notification.where({ id: current.id })
          .select(...notificationSelect)
          .updateFirst({ isRead: true, readAt: input.now }),
    });

    if (updated === null) {
      return yield* notificationNotFoundError("notification");
    }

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

      const base = db.orm.public.Notification.where({
        isRead: false,
        recipientId: userId,
      });

      const scoped =
        noticeIds.length === 0
          ? base
          : base.where((notification) =>
              or(notification.slug.in(slugIds), notification.id.in(numericIds))
            );

      return await scoped.updateAndCount({
        isRead: true,
        readAt: input.now,
      });
    },
  });

type NoticeRecordChecker = (input: {
  actorId: bigint;
  db: DatabaseClient;
  subjectSlug: string;
}) => Promise<boolean>;

const noticeRecordExistsByType = {
  placement: async ({ actorId, db, subjectSlug }) =>
    (await db.orm.public.Placement.where({
      slug: subjectSlug,
      studentId: actorId,
    })
      .select("id")
      .first()) !== null,
  weekly_report: async ({ actorId, db, subjectSlug }) =>
    (await db.orm.public.WeeklyReport.where({
      slug: subjectSlug,
      studentId: actorId,
    })
      .select("id")
      .first()) !== null,
  external_placement: async ({ actorId, db, subjectSlug }) =>
    (await db.orm.public.ExternalPlacementRequest.where({
      slug: subjectSlug,
      studentId: actorId,
    })
      .select("id")
      .first()) !== null,
  external_placement_request: async ({ actorId, db, subjectSlug }) =>
    (await db.orm.public.ExternalPlacementRequest.where({
      slug: subjectSlug,
      studentId: actorId,
    })
      .select("id")
      .first()) !== null,
  company_complaint: async ({ actorId, db, subjectSlug }) =>
    (await db.orm.public.CompanyComplaint.where({
      complainantId: actorId,
      slug: subjectSlug,
    })
      .select("id")
      .first()) !== null,
  account_correction: async ({ actorId, db, subjectSlug }) =>
    (await db.orm.public.AccountCorrectionRequest.where({ slug: subjectSlug })
      .where((request) =>
        or(request.requesterId.eq(actorId), request.targetUserId.eq(actorId))
      )
      .select("id")
      .first()) !== null,
  account_correction_request: async ({ actorId, db, subjectSlug }) =>
    (await db.orm.public.AccountCorrectionRequest.where({ slug: subjectSlug })
      .where((request) =>
        or(request.requesterId.eq(actorId), request.targetUserId.eq(actorId))
      )
      .select("id")
      .first()) !== null,
  announcement: async ({ actorId, db, subjectSlug }) =>
    (await db.orm.public.Announcement.where({ slug: subjectSlug })
      .where((announcement) =>
        or(
          announcement.status.in(["published", "archived"]),
          announcement.audienceResolved.eq(false),
          announcement.announcementReceipts.some((receipt) =>
            receipt.userId.eq(actorId)
          )
        )
      )
      .select("id")
      .first()) !== null,
  application: async ({ actorId, db, subjectSlug }) =>
    (await db.orm.public.Application.where({
      slug: subjectSlug,
      studentId: actorId,
    })
      .select("id")
      .first()) !== null,
  internship_application: async ({ actorId, db, subjectSlug }) =>
    (await db.orm.public.Application.where({
      slug: subjectSlug,
      studentId: actorId,
    })
      .select("id")
      .first()) !== null,
  offer: async ({ actorId, db, subjectSlug }) =>
    (await db.orm.public.Offer.where({ slug: subjectSlug })
      .where((offer) =>
        offer.application.some((application) =>
          application.studentId.eq(actorId)
        )
      )
      .select("id")
      .first()) !== null,
  requirement: async ({ actorId, db, subjectSlug }) => {
    const requirement = await db.orm.public.Requirement.where({
      slug: subjectSlug,
      status: "active",
    })
      .select("id")
      .first();

    if (requirement !== null) {
      return true;
    }

    const submission = await db.orm.public.DocumentSubmission.where({
      slug: subjectSlug,
    })
      .where((submission) =>
        or(
          submission.placement.some((placement) =>
            placement.studentId.eq(actorId)
          ),
          submission.studentId.eq(actorId)
        )
      )
      .select("id")
      .first();

    return submission !== null;
  },
  document_submission: async ({ actorId, db, subjectSlug }) =>
    (await db.orm.public.DocumentSubmission.where({ slug: subjectSlug })
      .where((submission) =>
        or(
          submission.placement.some((placement) =>
            placement.studentId.eq(actorId)
          ),
          submission.studentId.eq(actorId)
        )
      )
      .select("id")
      .first()) !== null,
  placement_request: async ({ actorId, db, subjectSlug }) =>
    (await db.orm.public.PlacementChangeRequest.where({ slug: subjectSlug })
      .where((request) =>
        or(
          request.placement.some((placement) =>
            placement.studentId.eq(actorId)
          ),
          request.requestedById.eq(actorId)
        )
      )
      .select("id")
      .first()) !== null,
  time_record: async ({ actorId, db, subjectSlug }) =>
    (await db.orm.public.TimeRecord.where({
      slug: subjectSlug,
      studentId: actorId,
    })
      .select("id")
      .first()) !== null,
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
