import type { StudentNoticeInput } from "@core/modules/notifications/domain/notification";
import { studentNoticeEvent } from "@core/modules/notifications/domain/notification";
import { DateTime, Effect } from "effect";

import { NotificationsRepository } from "./ports/notifications-repository";

export const queueStudentNotice = Effect.fn("notifications.queueStudentNotice")(
  function* queueStudentNotice(
    input: StudentNoticeInput & { availableAt?: Date }
  ) {
    const repository = yield* NotificationsRepository;
    const event = studentNoticeEvent(input);

    return yield* repository.enqueueNotice({
      availableAt: input.availableAt ?? DateTime.toDateUtc(yield* DateTime.now),
      payload: event.payload,
    });
  }
);
