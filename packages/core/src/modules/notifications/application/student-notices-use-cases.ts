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
  StudentNoticeCategoryKey,
  StudentNotificationRecord,
  StudentNoticeItemView,
  StudentNoticeListView,
  StudentNoticeView,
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
  accountGuard(actor, action).pipe(
    Effect.flatMap(() =>
      actor.role === "student"
        ? Effect.void
        : Effect.fail(notificationForbiddenError("student_account_only"))
    )
  );

const studentNoticeInFilter = (input: {
  bounds: ReturnType<typeof noticeDateBounds>;
  category: StudentNoticeCategoryKey | null;
  record: StudentNotificationRecord;
  search: string;
  view: StudentNoticeView;
}) => {
  const { bounds, category, record, search, view } = input;

  if (view === "unread" && record.isRead) {
    return false;
  }

  if (
    category !== null &&
    studentNoticeCategoryForType(record.notificationType) !== category
  ) {
    return false;
  }

  if (!studentNoticeMatchesSearch(record, search)) {
    return false;
  }

  const createdAtMs = Date.parse(record.createdAt);

  if (bounds.from !== null && createdAtMs < bounds.from.getTime()) {
    return false;
  }

  if (bounds.to !== null && createdAtMs > bounds.to.getTime()) {
    return false;
  }

  return true;
};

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

    const filtered = records.filter((record) =>
      studentNoticeInFilter({
        bounds,
        category,
        record,
        search,
        view,
      })
    );

    const hrefs =
      filtered.length === 0
        ? []
        : yield* repository.resolveNoticeRecordHrefs({
            actorId: input.actor.userId,
            subjects: filtered.map((record) => ({
              subjectSlug: record.subjectSlug,
              subjectType: record.subjectType,
            })),
          });

    const items: StudentNoticeItemView[] = filtered.map((record, index) => {
      const categoryKey = studentNoticeCategoryForType(record.notificationType);
      const recordHref = hrefs[index] ?? null;

      return {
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
      };
    });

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
