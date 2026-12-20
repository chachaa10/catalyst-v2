import { authorize } from "@core/modules/identity/identity.public";
import {
  isStudentNoticeCategoryKey,
  isStudentNoticeView,
  noticeDateBounds,
  normalizeNoticeDate,
  studentNoticeCategoryForType,
  studentNoticeCategoryLabel,
  studentNoticeMatchesSearch,
} from "@core/modules/notifications/domain/student-notices-types";
import type {
  StudentNoticeItemView,
  StudentNoticeListView,
} from "@core/modules/notifications/domain/student-notices-types";
import type { Actor } from "@core/shared/actor";
import { Effect } from "effect";

import {
  notificationErrorFromIdentity,
  notificationForbiddenError,
} from "./notification-errors";
import { NoticeReadsRepository } from "./ports/notice-reads-repository";
import { StudentNoticesRepository } from "./ports/student-notices-repository";

const accountGuard = (actor: Actor, action: "read" | "update") =>
  authorize({
    action,
    actor,
    resource: "account",
    targetId: actor.userId,
    targetType: "user",
  }).pipe(Effect.mapError(notificationErrorFromIdentity));

const studentGuard = (actor: Actor, action: "read" | "update") =>
  Effect.gen(function* studentGuardEffect() {
    yield* accountGuard(actor, action);

    if (actor.role !== "student") {
      return yield* notificationForbiddenError("student_account_only");
    }
  });

export const listStudentNotices = Effect.fn("notifications.listStudentNotices")(
  function* listStudentNotices(input: {
    actor: Actor;
    category: string | null;
    from: string | null;
    search: string | null;
    to: string | null;
    view: string | null;
  }) {
    yield* studentGuard(input.actor, "read");
    const repository = yield* StudentNoticesRepository;
    const reads = yield* NoticeReadsRepository;

    const [records, unreadCount] = yield* Effect.all(
      [
        repository.listStudentNotifications({
          userId: input.actor.userId,
        }),
        reads.unreadCount({ userId: input.actor.userId }),
      ],
      { concurrency: "unbounded" }
    );

    const view = isStudentNoticeView(input.view) ? input.view : "all";

    const category = isStudentNoticeCategoryKey(input.category)
      ? input.category
      : null;

    const search = input.search?.trim() ?? "";

    const bounds = noticeDateBounds(
      normalizeNoticeDate(input.from),
      normalizeNoticeDate(input.to)
    );

    const items: StudentNoticeItemView[] = [];

    for (const record of records) {
      if (view === "unread" && record.isRead) {
        continue;
      }

      const categoryKey = studentNoticeCategoryForType(record.notificationType);

      if (category !== null && categoryKey !== category) {
        continue;
      }

      if (!studentNoticeMatchesSearch(record, search)) {
        continue;
      }

      const createdAt = new Date(record.createdAt);

      if (bounds.from !== null && createdAt.getTime() < bounds.from.getTime()) {
        continue;
      }

      if (bounds.to !== null && createdAt.getTime() > bounds.to.getTime()) {
        continue;
      }

      const recordHref = yield* repository.resolveNoticeRecordHref({
        actorId: input.actor.userId,
        subjectSlug: record.subjectSlug,
        subjectType: record.subjectType,
      });

      items.push({
        body: record.body,
        categoryKey,
        categoryLabel: studentNoticeCategoryLabel(categoryKey),
        createdAt: record.createdAt,
        id: record.id,
        isRead: record.isRead,
        notificationType: record.notificationType,
        readAt: record.readAt,
        recordAvailable: recordHref !== null,
        recordHref,
        subjectSlug: record.subjectSlug,
        subjectType: record.subjectType,
        title: record.title,
      });
    }

    return { items, unreadCount } satisfies StudentNoticeListView;
  }
);

export const markStudentNoticeRead = Effect.fn(
  "notifications.markStudentNoticeRead"
)(function* markStudentNoticeRead(input: {
  actor: Actor;
  noticeId: string;
  now: Date;
}) {
  yield* studentGuard(input.actor, "update");
  const repository = yield* StudentNoticesRepository;

  const result = yield* repository.markStudentNotificationRead({
    noticeId: input.noticeId,
    now: input.now,
    userId: input.actor.userId,
  });

  return {
    changed: result.changed,
    title: result.notification.title,
  };
});

export const markStudentNoticesRead = Effect.fn(
  "notifications.markStudentNoticesRead"
)(function* markStudentNoticesRead(input: { actor: Actor; now: Date }) {
  yield* studentGuard(input.actor, "update");
  const repository = yield* StudentNoticesRepository;

  const count = yield* repository.markStudentNotificationsRead({
    now: input.now,
    userId: input.actor.userId,
  });

  return { count };
});

export const openStudentNotice = Effect.fn("notifications.openStudentNotice")(
  function* openStudentNotice(input: {
    actor: Actor;
    noticeId: string;
    now: Date;
  }) {
    yield* studentGuard(input.actor, "update");
    const repository = yield* StudentNoticesRepository;

    const result = yield* repository.markStudentNotificationRead({
      noticeId: input.noticeId,
      now: input.now,
      userId: input.actor.userId,
    });

    const href = yield* repository.resolveNoticeRecordHref({
      actorId: input.actor.userId,
      subjectSlug: result.notification.subjectSlug,
      subjectType: result.notification.subjectType,
    });

    return {
      changed: result.changed,
      href,
      title: result.notification.title,
    };
  }
);
