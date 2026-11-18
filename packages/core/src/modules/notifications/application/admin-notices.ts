import { Effect } from "effect";

import type { AdminNoticeInput, NotificationRow } from "../domain/notification";
import { adminNoticeEvent } from "../domain/notification";
import { NotificationsRepository } from "./ports/notifications-repository";

/**
 * Queue one notice in the outbox.
 * The caller writes the state change in the same transaction as the event.
 * The caller resolves the recipient.
 */
export const queueAdminNotice = Effect.fn("notifications.queueAdminNotice")(
  function* queueAdminNotice(input: AdminNoticeInput & { availableAt?: Date }) {
    const repository = yield* NotificationsRepository;
    const event = adminNoticeEvent(input);
    return yield* repository.enqueueNotice({
      availableAt: input.availableAt ?? new Date(),
      payload: event.payload,
    });
  }
);

/** Drain one batch of the notice outbox into delivery rows. */
export const deliverNoticeOutbox = Effect.fn(
  "notifications.deliverNoticeOutbox"
)(function* deliverNoticeOutbox(input: { limit?: number; now: Date }) {
  const repository = yield* NotificationsRepository;
  const events = yield* repository.claimOutboxEvents({
    limit: Math.min(Math.max(input.limit ?? 50, 1), 50),
    now: input.now,
  });
  const created: NotificationRow[] = [];
  for (const event of events) {
    const row = yield* repository.createNotification({
      recipientEmail: event.payload.recipientEmail,
      relatedId: event.payload.relatedId,
      relatedType: event.payload.relatedType,
      template: event.payload.template,
      userId: event.payload.recipientUserId,
      variables: event.payload.variables,
    });
    yield* repository.completeOutboxEvent(event.id);
    created.push(row);
  }
  return created;
});

/** The send job records the result. The row keeps the state and the error. */
export const recordNoticeDelivery = Effect.fn(
  "notifications.recordNoticeDelivery"
)(function* recordNoticeDelivery(input: {
  error?: string | null;
  id: string;
  now: Date;
  status: "failed" | "sent";
}) {
  const repository = yield* NotificationsRepository;
  return yield* repository.recordDelivery(input);
});
