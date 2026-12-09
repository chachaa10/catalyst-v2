import { DatabaseService } from "@core/shared/database";
import { Effect, Layer } from "effect";

import { ApplicationsRepository } from "./application/ports/applications-repository";
import { createPrismaApplicationsRepository } from "./persistence/prisma-applications-repository";

export const ApplicationsLayer = Layer.effect(
  ApplicationsRepository,
  Effect.gen(function* buildRepository() {
    const { db } = yield* DatabaseService;

    return ApplicationsRepository.of(createPrismaApplicationsRepository(db));
  })
);
