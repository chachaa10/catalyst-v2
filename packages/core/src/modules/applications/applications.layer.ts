import { DatabaseService } from "@core/shared/database";
import { Effect, Layer } from "effect";

import { ApplicationsRepository } from "./application/ports/applications-repository";
import { createPrismaApplicationsRepository } from "./persistence/prisma-applications-repository";

export const ApplicationsRepositoryLive = Layer.effect(
  ApplicationsRepository,
  Effect.gen(function* ApplicationsRepositoryLive() {
    const { db } = yield* DatabaseService;

    return ApplicationsRepository.of(createPrismaApplicationsRepository(db));
  })
);

export const ApplicationsLayer = ApplicationsRepositoryLive;
