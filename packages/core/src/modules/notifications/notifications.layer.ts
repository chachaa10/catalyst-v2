import { Effect, Layer } from "effect";

import { notificationUnavailableError } from "./application/notification-errors";
import { InboxReadsRepository } from "./application/ports/inbox-reads-repository";
import { InboxWritesRepository } from "./application/ports/inbox-writes-repository";
import { NoticeMailer } from "./application/ports/notice-mailer";
import { NoticeOutboxRepository } from "./application/ports/notice-outbox-repository";
import { NoticeReadsRepository } from "./application/ports/notice-reads-repository";
import { NoticeRelayRepository } from "./application/ports/notice-relay-repository";
import { StudentNoticesRepository } from "./application/ports/student-notices-repository";
import { createPrismaNotificationsAdapter } from "./persistence/prisma-notifications-adapter";

const adapter = createPrismaNotificationsAdapter();

const NotificationsRepositoriesLive = Layer.mergeAll(
  Layer.succeed(NoticeOutboxRepository, NoticeOutboxRepository.of(adapter)),
  Layer.succeed(NoticeReadsRepository, NoticeReadsRepository.of(adapter)),
  Layer.succeed(NoticeRelayRepository, NoticeRelayRepository.of(adapter)),
  Layer.succeed(StudentNoticesRepository, StudentNoticesRepository.of(adapter)),
  Layer.succeed(InboxReadsRepository, InboxReadsRepository.of(adapter)),
  Layer.succeed(InboxWritesRepository, InboxWritesRepository.of(adapter))
);

const NoticeMailerDisabled = Layer.succeed(
  NoticeMailer,
  NoticeMailer.of({
    send: () =>
      Effect.fail(
        notificationUnavailableError({
          reason: "mailer_not_configured",
          transient: false,
        })
      ),
  })
);

export const notificationsLayer = (mailer: Layer.Layer<NoticeMailer>) =>
  Layer.merge(NotificationsRepositoriesLive, mailer);

export const NotificationsLayer = notificationsLayer(NoticeMailerDisabled);
