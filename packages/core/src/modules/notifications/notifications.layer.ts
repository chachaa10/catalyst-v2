import { Effect, Layer } from "effect";

import { DatabaseService } from "../../shared/database";
import { unavailableError } from "../../shared/errors";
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

/**
 * The default transport. It refuses every send, so a caller that forgets to
 * provide the mail transport records a clear failure and never a false sent.
 */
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

/** The repository with the chosen email transport. */
export const notificationsLayer = (mailer: Layer.Layer<NoticeMailer>) =>
  Layer.merge(NotificationsRepositoryLive, mailer);

export const NotificationsLayer = notificationsLayer(NoticeMailerDisabled);
