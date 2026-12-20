import type { StudentNoticeInput } from "@core/modules/notifications/domain/notification";
import { studentNoticeEvent } from "@core/modules/notifications/domain/notification";
import { DateTime, Effect } from "effect";

import { NoticeOutboxRepository } from "./ports/notice-outbox-repository";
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
