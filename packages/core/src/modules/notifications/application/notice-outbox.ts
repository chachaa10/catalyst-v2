import type {
  RepresentativeNoticeInput,
  StudentNoticeInput,
} from "@core/modules/notifications/domain/notification";
import {
  representativeNoticeEvent,
  studentNoticeEvent,
} from "@core/modules/notifications/domain/notification";
import { DateTime, Effect } from "effect";

import { NoticeOutboxRepository } from "./ports/notice-outbox-repository";
import type { TransactionalEmailJobInput } from "./ports/notice-outbox-repository";
import { inNotificationTransaction } from "./transaction";

export const queueStudentNotice = Effect.fn("notifications.queueStudentNotice")(
  function* queueStudentNotice(
    input: StudentNoticeInput & { availableAt?: Date }
  ) {
    const repository = yield* NoticeOutboxRepository;
    const event = studentNoticeEvent(input);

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

export const queueRepresentativeNotice = Effect.fn(
  "notifications.queueRepresentativeNotice"
)(function* queueRepresentativeNotice(
  input: RepresentativeNoticeInput & { availableAt?: Date }
) {
  const repository = yield* NoticeOutboxRepository;
  const event = representativeNoticeEvent(input);

  return yield* inNotificationTransaction(
    "queue_notice",
    repository.enqueueNotice({
      availableAt: input.availableAt ?? DateTime.toDateUtc(yield* DateTime.now),
      payload: event.payload,
    })
  );
});

export const queueTransactionalEmail = Effect.fn(
  "notifications.queueTransactionalEmail"
)(function* queueTransactionalEmail(
  input: TransactionalEmailJobInput & { now?: Date }
) {
  const repository = yield* NoticeOutboxRepository;
  const now = input.now ?? DateTime.toDateUtc(yield* DateTime.now);

  return yield* inNotificationTransaction(
    "queue_notice",
    repository.enqueueTransactionalEmail({
      ...input,
      availableAt: input.availableAt ?? now,
    })
  );
});

export const deliverBroadcast = Effect.fn("notifications.deliverBroadcast")(
  function* deliverBroadcast(input: {
    userId: string;
    email: string;
    title: string;
    slug: string;
    audience: string;
    sendEmail: boolean;
  }) {
    const repository = yield* NoticeOutboxRepository;
    yield* repository.createNotification({
      userId: input.userId,
      recipientEmail: input.email,
      relatedId: input.slug,
      relatedType: "announcement",
      template: "student_announcement",
      variables: { title: input.title, sectionCode: input.audience },
      sendEmail: input.sendEmail,
    });
  }
);
