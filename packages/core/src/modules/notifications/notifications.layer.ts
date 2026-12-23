import { resilientNoticeMailerLayer } from "@core/modules/notifications/application/notice-mailer-resilience";
import { notificationUnavailableError } from "@core/modules/notifications/application/notification-errors";
import type { ResiliencePolicy } from "@core/shared/resilience";
import { Effect, Layer } from "effect";

import { createEmailQueue, EmailQueue } from "./application/email-queue";
import { EmailQueueRepository } from "./application/ports/email-queue-repository";
import { InboxReadsRepository } from "./application/ports/inbox-reads-repository";
import { InboxWritesRepository } from "./application/ports/inbox-writes-repository";
import { NoticeMailer } from "./application/ports/notice-mailer";
import { NoticeOutboxRepository } from "./application/ports/notice-outbox-repository";
import { NoticeReadsRepository } from "./application/ports/notice-reads-repository";
import { NoticeRelayRepository } from "./application/ports/notice-relay-repository";
import { StudentNoticesRepository } from "./application/ports/student-notices-repository";
import { createPrismaEmailQueueRepository } from "./persistence/prisma-email-queue-repository";
import { createPrismaNotificationsAdapter } from "./persistence/prisma-notifications-adapter";

const adapter = createPrismaNotificationsAdapter();
const emailQueueRepository = createPrismaEmailQueueRepository();

const NotificationsRepositoriesLive = Layer.mergeAll(
  Layer.succeed(
    EmailQueueRepository,
    EmailQueueRepository.of(emailQueueRepository)
  ),
  Layer.succeed(
    EmailQueue,
    EmailQueue.of(createEmailQueue(emailQueueRepository))
  ),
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

export const notificationsLayer = (
  mailer: Layer.Layer<NoticeMailer> = NoticeMailerDisabled,
  policy?: ResiliencePolicy
) =>
  Layer.merge(
    NotificationsRepositoriesLive,
    resilientNoticeMailerLayer(mailer, policy)
  );

export const NotificationsLayer = notificationsLayer();
