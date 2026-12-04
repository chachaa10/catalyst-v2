import { DatabaseService } from "@core/shared/database";
import { unavailableError } from "@core/shared/errors";
import { Effect, Layer } from "effect";

import { NoticeMailer } from "./application/ports/notice-mailer";
import { NotificationsRepository } from "./application/ports/notifications-repository";
import { createPrismaNotificationsRepository } from "./persistence/prisma-notifications-repository";

export const NotificationsRepositoryLive = Layer.effect(
  NotificationsRepository,
  Effect.gen(function* NotificationsRepositoryLive() {
    const { db } = yield* DatabaseService;

    return NotificationsRepository.of(createPrismaNotificationsRepository(db));
  })
);

export const NoticeMailerDisabled = Layer.succeed(
  NoticeMailer,
  NoticeMailer.of({
    send: () =>
      Effect.fail(
        unavailableError(
          "The email service is not configured. Set SMTP_USER and SMTP_PASSWORD."
        )
      ),
  })
);

export const notificationsLayer = (mailer: Layer.Layer<NoticeMailer>) =>
  Layer.merge(NotificationsRepositoryLive, mailer);

export const NotificationsLayer = notificationsLayer(NoticeMailerDisabled);
