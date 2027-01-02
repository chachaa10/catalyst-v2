import { authorize } from "@core/modules/identity/identity.public";
import type { NotificationStatus } from "@core/modules/notifications/domain/notification";
import type { Actor } from "@core/shared/actor";
import { Effect } from "effect";

import {
  notificationErrorFromIdentity,
  notificationForbiddenError,
} from "./notification-errors";
import { recordNotificationAudits } from "./notification-event-recording";
import { NoticeOutboxRepository } from "./ports/notice-outbox-repository";
import { NoticeReadsRepository } from "./ports/notice-reads-repository";
import { inNotificationTransaction } from "./transaction";

const guard = (input: {
  action: "read" | "update";
  actor: Actor;
  targetId: string;
}) =>
  authorize({
    action: input.action,
    actor: input.actor,
    resource: "account",
    targetId: input.targetId,
    targetType: "user",
  }).pipe(Effect.mapError(notificationErrorFromIdentity));

export const listOwnNotices = Effect.fn("notifications.listOwnNotices")(
  function* listOwnNotices(input: {
    actor: Actor;
    limit?: number;
    unreadOnly?: boolean;
  }) {
    yield* guard({
      action: "read",
      actor: input.actor,
      targetId: input.actor.userId,
    });
    const repository = yield* NoticeReadsRepository;

    const query: Parameters<typeof repository.listNotifications>[0] = {
      userId: input.actor.userId,
    };

    if (input.limit !== undefined) {
      query.limit = input.limit;
    }

    if (input.unreadOnly !== undefined) {
      query.unreadOnly = input.unreadOnly;
    }

    return yield* repository.listNotifications(query);
  }
);

const requireAdmin = (actor: Actor) =>
  actor.role === "admin"
    ? Effect.void
    : Effect.fail(notificationForbiddenError("action_not_allowed"));

export const listFailedNotices = Effect.fn("notifications.listFailedNotices")(
  function* listFailedNotices(input: { actor: Actor; limit?: number }) {
    yield* guard({
      action: "read",
      actor: input.actor,
      targetId: input.actor.userId,
    });
    yield* requireAdmin(input.actor);
    const repository = yield* NoticeReadsRepository;

    const query: Parameters<typeof repository.listNotifications>[0] = {
      status: "failed",
    };

    if (input.limit !== undefined) {
      query.limit = input.limit;
    }

    return yield* repository.listNotifications(query);
  }
);

export const listNoticesByStatus = Effect.fn(
  "notifications.listNoticesByStatus"
)(function* listNoticesByStatus(input: {
  actor: Actor;
  limit?: number;
  status?: NotificationStatus | null;
}) {
  yield* guard({
    action: "read",
    actor: input.actor,
    targetId: input.actor.userId,
  });
  yield* requireAdmin(input.actor);
  const repository = yield* NoticeReadsRepository;

  return yield* repository.listNotifications(input);
});

export const readNoticeRecipientEmail = Effect.fn(
  "notifications.readNoticeRecipientEmail"
)(function* readNoticeRecipientEmail(input: { actor: Actor; id: string }) {
  yield* guard({
    action: "read",
    actor: input.actor,
    targetId: input.actor.userId,
  });
  yield* requireAdmin(input.actor);
  const repository = yield* NoticeReadsRepository;

  return yield* repository.readNotificationRecipient({ id: input.id });
});

export const readNoticeCounts = Effect.fn("notifications.readNoticeCounts")(
  function* readNoticeCounts(input: { actor: Actor }) {
    yield* guard({
      action: "read",
      actor: input.actor,
      targetId: input.actor.userId,
    });
    const repository = yield* NoticeReadsRepository;

    const [failed, unread] = yield* Effect.all(
      [
        input.actor.role === "admin"
          ? repository.failedCount
          : Effect.succeed(0),
        repository.unreadCount({ userId: input.actor.userId }),
      ],
      { concurrency: "unbounded" }
    );

    return { failed, unread };
  }
);

export const markNoticesRead = Effect.fn("notifications.markNoticesRead")(
  function* markNoticesRead(input: { actor: Actor; now: Date }) {
    yield* guard({
      action: "update",
      actor: input.actor,
      targetId: input.actor.userId,
    });
    const repository = yield* NoticeReadsRepository;

    return yield* repository.markAllRead({
      now: input.now,
      userId: input.actor.userId,
    });
  }
);

export const retryNotice = Effect.fn("notifications.retryNotice")(
  function* retryNotice(input: { actor: Actor; id: string; now: Date }) {
    yield* guard({
      action: "update",
      actor: input.actor,
      targetId: input.actor.userId,
    });
    yield* requireAdmin(input.actor);
    const repository = yield* NoticeOutboxRepository;

    return yield* inNotificationTransaction(
      "resend_notice",
      Effect.gen(function* retryNoticeTransaction() {
        const outcome = yield* repository.retryNotification({
          actorId: input.actor.userId,
          actorRole: input.actor.role,
          id: input.id,
          now: input.now,
        });

        yield* recordNotificationAudits(outcome.auditEvents, "resend_notice");

        return outcome.notice;
      })
    );
  }
);
