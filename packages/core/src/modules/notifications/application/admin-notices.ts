import type {
  AdminNoticeInput,
  NotificationRow,
} from "@core/modules/notifications/domain/notification";
import { adminNoticeEvent } from "@core/modules/notifications/domain/notification";
import { DateTime, Effect } from "effect";

import { NotificationsRepository } from "./ports/notifications-repository";
import { inNotificationTransaction } from "./transaction";

export const queueAdminNotice = Effect.fn("notifications.queueAdminNotice")(
  function* queueAdminNotice(input: AdminNoticeInput & { availableAt?: Date }) {
    const repository = yield* NotificationsRepository;
    const event = adminNoticeEvent(input);

    return yield* inNotificationTransaction(
      "queue_notice",
      repository.enqueueNotice({
        availableAt:
          input.availableAt ?? DateTime.toDateUtc(yield* DateTime.now),
        payload: event.payload,
      })
    );
  }
);

export const deliverNoticeOutbox = Effect.fn(
  "notifications.deliverNoticeOutbox"
)(function* deliverNoticeOutbox(input: { limit?: number; now: Date }) {
  const repository = yield* NotificationsRepository;

  const events = yield* inNotificationTransaction(
    "read_notice_queue",
    repository.claimOutboxEvents({
      limit: Math.min(Math.max(input.limit ?? 50, 1), 50),
      now: input.now,
    })
  );

  const created: NotificationRow[] = [];

  for (const event of events) {
    const row = yield* inNotificationTransaction(
      "create_notice",
      Effect.gen(function* deliverNoticeEvent() {
        const createdRow = yield* repository.createNotification({
          recipientEmail: event.payload.recipientEmail,
          relatedId: event.payload.relatedId,
          relatedType: event.payload.relatedType,
          template: event.payload.template,
          userId: event.payload.recipientUserId,
          variables: event.payload.variables,
        });

        yield* repository.completeOutboxEvent(event.id);

        return createdRow;
      })
    );

    created.push(row);
  }

  return created;
});

export const recordNoticeDelivery = Effect.fn(
  "notifications.recordNoticeDelivery"
)(function* recordNoticeDelivery(input: {
  error?: string | null;
  id: string;
  now: Date;
  status: "failed" | "sent";
}) {
  const repository = yield* NotificationsRepository;

  return yield* inNotificationTransaction(
    "record_notice_delivery",
    repository.recordDelivery(input)
  );
});
