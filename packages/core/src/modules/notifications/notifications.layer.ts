import { Effect, Layer } from "effect";

import { notificationUnavailableError } from "./application/notification-errors";
import { NoticeMailer } from "./application/ports/notice-mailer";
import { NotificationsRepository } from "./application/ports/notifications-repository";
import { createPrismaNotificationsRepository } from "./persistence/prisma-notifications-repository";

const NotificationsRepositoryLive = Layer.succeed(
  NotificationsRepository,
  NotificationsRepository.of(createPrismaNotificationsRepository())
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
  Layer.merge(NotificationsRepositoryLive, mailer);

export const NotificationsLayer = notificationsLayer(NoticeMailerDisabled);
