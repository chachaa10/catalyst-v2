import { Effect, Layer } from "effect";

import { DatabaseService } from "../../shared/database";
import { NotificationsRepository } from "./application/ports/notifications-repository";
import { createPrismaNotificationsRepository } from "./persistence/prisma-notifications-repository";

export const NotificationsRepositoryLive = Layer.effect(
  NotificationsRepository,
  Effect.gen(function* NotificationsRepositoryLive() {
    const { db } = yield* DatabaseService;
    return NotificationsRepository.of(createPrismaNotificationsRepository(db));
  })
);

export const NotificationsLayer = NotificationsRepositoryLive;
