import { Effect } from "effect";

import type { Actor } from "../../../shared/actor";
import { authorize } from "../../identity/identity.public";
import type { NotificationStatus } from "../domain/notification";
import { NotificationsRepository } from "./ports/notifications-repository";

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
  });

/** The bell reads the own notices. */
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
    const repository = yield* NotificationsRepository;
    return yield* repository.listNotifications({
      limit: input.limit,
      unreadOnly: input.unreadOnly,
      userId: input.actor.userId,
    });
  }
);

/** The list of failed notices. The home and the notice list show it. */
export const listFailedNotices = Effect.fn("notifications.listFailedNotices")(
  function* listFailedNotices(input: { actor: Actor; limit?: number }) {
    yield* guard({
      action: "read",
      actor: input.actor,
      targetId: input.actor.userId,
    });
    const repository = yield* NotificationsRepository;
    return yield* repository.listNotifications({
      limit: input.limit,
      status: "failed",
    });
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
  const repository = yield* NotificationsRepository;
  return yield* repository.listNotifications(input);
});

/** The two counts on the home and the bell. */
export const readNoticeCounts = Effect.fn("notifications.readNoticeCounts")(
  function* readNoticeCounts(input: { actor: Actor }) {
    yield* guard({
      action: "read",
      actor: input.actor,
      targetId: input.actor.userId,
    });
    const repository = yield* NotificationsRepository;
    const [failed, unread] = yield* Effect.all(
      [
        repository.failedCount(),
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
    const repository = yield* NotificationsRepository;
    return yield* repository.markAllRead({
      now: input.now,
      userId: input.actor.userId,
    });
  }
);

/**
 * A resend creates a new row. The old failed row stays for the record.
 * The audit holds the resend.
 */
export const retryNotice = Effect.fn("notifications.retryNotice")(
  function* retryNotice(input: { actor: Actor; id: string; now: Date }) {
    yield* guard({
      action: "update",
      actor: input.actor,
      targetId: input.actor.userId,
    });
    const repository = yield* NotificationsRepository;
    return yield* repository.retryNotification({
      actorId: input.actor.userId,
      actorRole: input.actor.role,
      id: input.id,
      now: input.now,
    });
  }
);
